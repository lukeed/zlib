const std = @import("std");
const flate = std.compress.flate;

const Input = struct { data: []const u8, deflated: []const u8 };

var io: std.Io = undefined;
var window: [flate.max_window_len]u8 = undefined;
const gpa = std.heap.smp_allocator;

pub fn main(init: std.process.Init) !void {
    io = init.io;
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    const large = try read(args[1], "large");
    const small = try read(args[1], "small");
    var buffer: [4096]u8 = undefined;
    var file: std.Io.File.Writer = .init(.stdout(), io, &buffer);
    const out = &file.interface;

    for ([_][]const u8{ "large", "small" }, [_][]Input{ large, small }) |group, inputs| {
        for (inputs) |input| {
            const data = try unpack(input.deflated, input.data.len);
            defer gpa.free(data);
            if (!std.mem.eql(u8, data, input.data)) return error.Wrong;
        }
        const ns = try measure(inputs, null);
        try out.print("inflate {s}\t{d}\t0\n", .{ group, ns });
    }
    for ([_]u8{ 1, 6, 9, 6 }, 0..) |level, n| {
        const inputs = if (n < 3) large else small;
        var size: usize = 0;
        for (inputs) |input| {
            var result = try pack(input.data, options(level));
            defer result.deinit();
            size += result.written().len;
            const data = try unpack(result.written(), input.data.len);
            defer gpa.free(data);
            if (!std.mem.eql(u8, data, input.data)) return error.Wrong;
        }
        const ns = try measure(inputs, options(level));
        try out.print("deflate {s} {d}\t{d}\t{d}\n", .{ if (n < 3) "large" else "small", level, ns, size });
    }
    try out.flush();
}

fn options(level: u8) flate.Compress.Options {
    return switch (level) {
        1 => .level_1,
        9 => .level_9,
        else => .level_6,
    };
}

fn pack(data: []const u8, opts: flate.Compress.Options) !std.Io.Writer.Allocating {
    var out: std.Io.Writer.Allocating = try .initCapacity(gpa, data.len + 64);
    var c = try flate.Compress.init(&out.writer, &window, .zlib, opts);
    try c.writer.writeAll(data);
    try c.finish();
    return out;
}

fn unpack(data: []const u8, size: usize) ![]u8 {
    var in: std.Io.Reader = .fixed(data);
    var d: flate.Decompress = .init(&in, .zlib, &window);
    const out = try gpa.alloc(u8, size);
    try d.reader.readSliceAll(out);
    return out;
}

fn once(inputs: []Input, opts: ?flate.Compress.Options) !void {
    for (inputs) |input| {
        if (opts) |o| {
            var result = try pack(input.data, o);
            std.mem.doNotOptimizeAway(result.written().ptr);
            result.deinit();
        } else {
            const data = try unpack(input.deflated, input.data.len);
            std.mem.doNotOptimizeAway(data.ptr);
            gpa.free(data);
        }
    }
}

fn now() u64 {
    return @intCast(std.Io.Clock.awake.now(io).nanoseconds);
}

fn measure(inputs: []Input, opts: ?flate.Compress.Options) !u64 {
    const start = now();
    while (true) {
        try once(inputs, opts);
        if (now() - start >= 200_000_000) break;
    }
    var samples: [1000]u64 = undefined;
    var n: usize = 0;
    var total: u64 = 0;
    while (n < 7 or (total < 400_000_000 and n < samples.len)) : (n += 1) {
        const from = now();
        try once(inputs, opts);
        samples[n] = now() - from;
        total += samples[n];
    }
    std.mem.sort(u64, samples[0..n], {}, std.sort.asc(u64));
    return samples[n / 2];
}

fn read(dir: []const u8, name: []const u8) ![]Input {
    const path = try std.fmt.allocPrint(gpa, "{s}/{s}.bin", .{ dir, name });
    const file = try std.Io.Dir.cwd().readFileAlloc(io, path, gpa, .unlimited);
    const inputs = try gpa.alloc(Input, std.mem.readInt(u32, file[0..4], .little));
    var at: usize = 4;
    for (inputs) |*input| {
        const size = std.mem.readInt(u32, file[at..][0..4], .little);
        const length = std.mem.readInt(u32, file[at + 4 ..][0..4], .little);
        at += 8;
        input.* = .{ .data = file[at..][0..size], .deflated = file[at + size ..][0..length] };
        at += size + length;
    }
    return inputs;
}

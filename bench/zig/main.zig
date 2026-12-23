const std = @import("std");
const flate = std.compress.flate;

const Input = struct {
    data: []const u8,
    deflated: []const u8,

    /// A raw stream is a zlib stream without its header and checksum.
    fn body(input: Input, format: flate.Container) []const u8 {
        return if (format == .raw) input.deflated[2 .. input.deflated.len - 4] else input.deflated;
    }
};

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

    for ([_]flate.Container{ .zlib, .raw }) |format| {
        for ([_][]const u8{ "large", "small" }, [_][]Input{ large, small }) |group, inputs| {
            for (inputs) |input| {
                const data = try unpack(input.body(format), input.data.len, format);
                defer gpa.free(data);
                if (!std.mem.eql(u8, data, input.data)) return error.Wrong;
            }
            const ns = try measure(inputs, format, null);
            try out.print("{s} inflate {s}\t{d}\t0\n", .{ @tagName(format), group, ns });
        }
        for ([_]u8{ 1, 6, 9, 6 }, 0..) |level, n| {
            if (format == .raw and level != 6) continue;
            const inputs = if (n < 3) large else small;
            var size: usize = 0;
            for (inputs) |input| {
                var result = try pack(input.data, format, options(level));
                defer result.deinit();
                size += result.written().len;
                const data = try unpack(result.written(), input.data.len, format);
                defer gpa.free(data);
                if (!std.mem.eql(u8, data, input.data)) return error.Wrong;
            }
            const ns = try measure(inputs, format, options(level));
            const group = if (n < 3) "large" else "small";
            try out.print("{s} deflate {s} {d}\t{d}\t{d}\n", .{ @tagName(format), group, level, ns, size });
        }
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

fn pack(data: []const u8, format: flate.Container, opts: flate.Compress.Options) !std.Io.Writer.Allocating {
    var out: std.Io.Writer.Allocating = try .initCapacity(gpa, data.len + 64);
    var c = try flate.Compress.init(&out.writer, &window, format, opts);
    try c.writer.writeAll(data);
    try c.finish();
    return out;
}

fn unpack(data: []const u8, size: usize, format: flate.Container) ![]u8 {
    var in: std.Io.Reader = .fixed(data);
    var d: flate.Decompress = .init(&in, format, &window);
    const out = try gpa.alloc(u8, size);
    try d.reader.readSliceAll(out);
    return out;
}

fn once(inputs: []Input, format: flate.Container, opts: ?flate.Compress.Options) !void {
    for (inputs) |input| {
        if (opts) |o| {
            var result = try pack(input.data, format, o);
            std.mem.doNotOptimizeAway(result.written().ptr);
            result.deinit();
        } else {
            const data = try unpack(input.body(format), input.data.len, format);
            std.mem.doNotOptimizeAway(data.ptr);
            gpa.free(data);
        }
    }
}

fn now() u64 {
    return @intCast(std.Io.Clock.awake.now(io).nanoseconds);
}

fn measure(inputs: []Input, format: flate.Container, opts: ?flate.Compress.Options) !u64 {
    const start = now();
    while (true) {
        try once(inputs, format, opts);
        if (now() - start >= 200_000_000) break;
    }
    var samples: [1000]u64 = undefined;
    var n: usize = 0;
    var total: u64 = 0;
    while (n < 7 or (total < 400_000_000 and n < samples.len)) : (n += 1) {
        const from = now();
        try once(inputs, format, opts);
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

use std::{hint::black_box, mem::MaybeUninit, time::Instant};

use flate2::{Compress, Compression, Decompress, FlushCompress, FlushDecompress};
use serde_json::json;

struct Input {
    data: Vec<u8>,
    packed: Vec<u8>,
}

impl Input {
    /// A raw stream is a zlib stream without its header and checksum.
    fn packed(&self, raw: bool) -> &[u8] {
        if raw { &self.packed[2..self.packed.len() - 4] } else { &self.packed }
    }
}

trait Codec {
    fn name(&self) -> &'static str;
    fn pack(&mut self, data: &[u8], level: u8, raw: bool) -> Vec<u8>;
    fn unpack(&mut self, data: &[u8], size: usize, raw: bool) -> Vec<u8>;
}

const TASKS: [(bool, &str, u8); 6] = [
    (false, "large", 1),
    (false, "large", 6),
    (false, "large", 9),
    (false, "small", 6),
    (true, "large", 6),
    (true, "small", 6),
];

fn main() {
    let dir = std::env::args().nth(1).expect("data directory");
    let groups = ["large", "small"].map(|name| (name, read(&format!("{dir}/{name}.bin"))));
    let mut rows = Vec::new();
    let codecs: [Box<dyn Codec>; 4] =
        [Box::new(Zlib), Box::new(Libdeflate), Box::new(Rs::default()), Box::new(Miniz)];
    for mut codec in codecs {
        let library = codec.name();
        for raw in [false, true] {
            for (group, inputs) in &groups {
                for i in inputs {
                    assert!(codec.unpack(i.packed(raw), i.data.len(), raw) == i.data, "{library} is wrong");
                }
                let ms = measure(|| {
                    for i in inputs {
                        black_box(codec.unpack(i.packed(raw), i.data.len(), raw));
                    }
                });
                let task = format!("{} inflate {group}", format(raw));
                rows.push(json!({ "library": library, "task": task, "ms": ms, "bytes": 0 }));
            }
        }
        for (raw, group, level) in TASKS {
            let inputs = &groups.iter().find(|(name, _)| *name == group).unwrap().1;
            let mut bytes = 0;
            for i in inputs {
                let output = codec.pack(&i.data, level, raw);
                bytes += output.len();
                assert!(Zlib.unpack(&output, i.data.len(), raw) == i.data, "{library} is wrong");
            }
            let ms = measure(|| {
                for i in inputs {
                    black_box(codec.pack(&i.data, level, raw));
                }
            });
            let task = format!("{} deflate {group} {level}", format(raw));
            rows.push(json!({ "library": library, "task": task, "ms": ms, "bytes": bytes }));
        }
    }
    println!("{}", serde_json::to_string(&rows).unwrap());
}

fn format(raw: bool) -> &'static str {
    if raw { "raw" } else { "zlib" }
}

struct Zlib;

impl Codec for Zlib {
    fn name(&self) -> &'static str {
        "zlib (C)"
    }

    fn pack(&mut self, data: &[u8], level: u8, raw: bool) -> Vec<u8> {
        unsafe {
            let mut state = MaybeUninit::<libz_sys::z_stream>::zeroed();
            let stream = state.as_mut_ptr();
            let bits = if raw { -15 } else { 15 };
            let code = libz_sys::deflateInit2_(
                stream,
                level.into(),
                libz_sys::Z_DEFLATED,
                bits,
                8,
                libz_sys::Z_DEFAULT_STRATEGY,
                libz_sys::zlibVersion(),
                size_of::<libz_sys::z_stream>() as _,
            );
            assert_eq!(code, libz_sys::Z_OK);
            let mut out = Vec::with_capacity(libz_sys::deflateBound(stream, data.len() as _) as usize);
            (*stream).next_in = data.as_ptr().cast_mut();
            (*stream).avail_in = data.len() as _;
            (*stream).next_out = out.as_mut_ptr();
            (*stream).avail_out = out.capacity() as _;
            assert_eq!(libz_sys::deflate(stream, libz_sys::Z_FINISH), libz_sys::Z_STREAM_END);
            out.set_len((*stream).total_out as usize);
            libz_sys::deflateEnd(stream);
            out
        }
    }

    fn unpack(&mut self, data: &[u8], size: usize, raw: bool) -> Vec<u8> {
        unsafe {
            let mut state = MaybeUninit::<libz_sys::z_stream>::zeroed();
            let stream = state.as_mut_ptr();
            let bits = if raw { -15 } else { 15 };
            let code = libz_sys::inflateInit2_(
                stream,
                bits,
                libz_sys::zlibVersion(),
                size_of::<libz_sys::z_stream>() as _,
            );
            assert_eq!(code, libz_sys::Z_OK);
            let mut out = Vec::with_capacity(size);
            (*stream).next_in = data.as_ptr().cast_mut();
            (*stream).avail_in = data.len() as _;
            (*stream).next_out = out.as_mut_ptr();
            (*stream).avail_out = size as _;
            assert_eq!(libz_sys::inflate(stream, libz_sys::Z_FINISH), libz_sys::Z_STREAM_END);
            out.set_len((*stream).total_out as usize);
            libz_sys::inflateEnd(stream);
            out
        }
    }
}

struct Libdeflate;

impl Codec for Libdeflate {
    fn name(&self) -> &'static str {
        "libdeflate (C)"
    }

    fn pack(&mut self, data: &[u8], level: u8, raw: bool) -> Vec<u8> {
        let mut c = libdeflater::Compressor::new(libdeflater::CompressionLvl::new(level.into()).unwrap());
        let mut out = vec![0; c.zlib_compress_bound(data.len())];
        let size = if raw { c.deflate_compress(data, &mut out) } else { c.zlib_compress(data, &mut out) }.unwrap();
        out.truncate(size);
        out
    }

    fn unpack(&mut self, data: &[u8], size: usize, raw: bool) -> Vec<u8> {
        let mut out = vec![0; size];
        let mut d = libdeflater::Decompressor::new();
        let size = if raw { d.deflate_decompress(data, &mut out) } else { d.zlib_decompress(data, &mut out) }.unwrap();
        out.truncate(size);
        out
    }
}

#[derive(Default)]
struct Rs;

impl Codec for Rs {
    fn name(&self) -> &'static str {
        "zlib-rs"
    }

    fn pack(&mut self, data: &[u8], level: u8, raw: bool) -> Vec<u8> {
        let mut c = Compress::new(Compression::new(level.into()), !raw);
        let mut out = Vec::with_capacity(data.len() + data.len() / 1000 + 64);
        let status = c.compress_vec(data, &mut out, FlushCompress::Finish).unwrap();
        assert_eq!(status, flate2::Status::StreamEnd);
        out
    }

    fn unpack(&mut self, data: &[u8], size: usize, raw: bool) -> Vec<u8> {
        let mut out = Vec::with_capacity(size + 1);
        let status = Decompress::new(!raw).decompress_vec(data, &mut out, FlushDecompress::Finish).unwrap();
        assert_eq!(status, flate2::Status::StreamEnd);
        out
    }
}

struct Miniz;

impl Codec for Miniz {
    fn name(&self) -> &'static str {
        "miniz_oxide"
    }

    fn pack(&mut self, data: &[u8], level: u8, raw: bool) -> Vec<u8> {
        if raw {
            return miniz_oxide::deflate::compress_to_vec(data, level);
        }
        miniz_oxide::deflate::compress_to_vec_zlib(data, level)
    }

    fn unpack(&mut self, data: &[u8], _: usize, raw: bool) -> Vec<u8> {
        if raw {
            return miniz_oxide::inflate::decompress_to_vec(data).unwrap();
        }
        miniz_oxide::inflate::decompress_to_vec_zlib(data).unwrap()
    }
}

fn read(path: &str) -> Vec<Input> {
    let file = std::fs::read(path).unwrap();
    let mut at = 0;
    let mut next = |n: usize| {
        at += n;
        file[at - n..at].to_vec()
    };
    let number = |part: Vec<u8>| u32::from_le_bytes(part.try_into().unwrap()) as usize;
    let count = number(next(4));
    let mut inputs = Vec::new();
    for _ in 0..count {
        let size = number(next(4));
        let length = number(next(4));
        inputs.push(Input { data: next(size), packed: next(length) });
    }
    inputs
}

fn measure(mut call: impl FnMut()) -> f64 {
    let start = Instant::now();
    while start.elapsed().as_millis() < 200 {
        call();
    }
    let mut samples = Vec::new();
    let mut total = 0.0;
    while samples.len() < 7 || (total < 400.0 && samples.len() < 1000) {
        let start = Instant::now();
        call();
        let ms = start.elapsed().as_secs_f64() * 1000.0;
        samples.push(ms);
        total += ms;
    }
    samples.sort_by(f64::total_cmp);
    samples[samples.len() / 2]
}

use std::{hint::black_box, time::Instant};

use flate2::{Compress, Compression, Decompress, FlushCompress, FlushDecompress};
use serde_json::json;

struct Input {
    data: Vec<u8>,
    packed: Vec<u8>,
}

trait Codec {
    fn name(&self) -> &'static str;
    fn pack(&mut self, data: &[u8], level: u8) -> Vec<u8>;
    fn unpack(&mut self, data: &[u8], size: usize) -> Vec<u8>;
}

const TASKS: [(&str, u8); 4] = [("large", 1), ("large", 6), ("large", 9), ("small", 6)];

fn main() {
    let dir = std::env::args().nth(1).expect("data directory");
    let groups = ["large", "small"].map(|name| (name, read(&format!("{dir}/{name}.bin"))));
    let mut rows = Vec::new();
    let codecs: [Box<dyn Codec>; 4] =
        [Box::new(Zlib), Box::new(Libdeflate), Box::new(Rs::default()), Box::new(Miniz)];
    for mut codec in codecs {
        let library = codec.name();
        for (group, inputs) in &groups {
            for i in inputs {
                assert!(codec.unpack(&i.packed, i.data.len()) == i.data, "{library} is wrong");
            }
            let ms = measure(|| {
                for i in inputs {
                    black_box(codec.unpack(&i.packed, i.data.len()));
                }
            });
            rows.push(json!({ "library": library, "task": format!("inflate {group}"), "ms": ms, "bytes": 0 }));
        }
        for (group, level) in TASKS {
            let inputs = &groups.iter().find(|(name, _)| *name == group).unwrap().1;
            let mut bytes = 0;
            for i in inputs {
                let output = codec.pack(&i.data, level);
                bytes += output.len();
                assert!(Zlib.unpack(&output, i.data.len()) == i.data, "{library} is wrong");
            }
            let ms = measure(|| {
                for i in inputs {
                    black_box(codec.pack(&i.data, level));
                }
            });
            rows.push(json!({ "library": library, "task": format!("deflate {group} {level}"), "ms": ms, "bytes": bytes }));
        }
    }
    println!("{}", serde_json::to_string(&rows).unwrap());
}

struct Zlib;

impl Codec for Zlib {
    fn name(&self) -> &'static str {
        "zlib (C)"
    }

    fn pack(&mut self, data: &[u8], level: u8) -> Vec<u8> {
        unsafe {
            let mut size = libz_sys::compressBound(data.len() as _);
            let mut out = Vec::with_capacity(size as usize);
            let code = libz_sys::compress2(out.as_mut_ptr(), &mut size, data.as_ptr(), data.len() as _, level.into());
            assert_eq!(code, libz_sys::Z_OK);
            out.set_len(size as usize);
            out
        }
    }

    fn unpack(&mut self, data: &[u8], size: usize) -> Vec<u8> {
        unsafe {
            let mut length = size as _;
            let mut out = Vec::with_capacity(size);
            let code = libz_sys::uncompress(out.as_mut_ptr(), &mut length, data.as_ptr(), data.len() as _);
            assert_eq!(code, libz_sys::Z_OK);
            out.set_len(length as usize);
            out
        }
    }
}

struct Libdeflate;

impl Codec for Libdeflate {
    fn name(&self) -> &'static str {
        "libdeflate (C)"
    }

    fn pack(&mut self, data: &[u8], level: u8) -> Vec<u8> {
        let mut c = libdeflater::Compressor::new(libdeflater::CompressionLvl::new(level.into()).unwrap());
        let mut out = vec![0; c.zlib_compress_bound(data.len())];
        let size = c.zlib_compress(data, &mut out).unwrap();
        out.truncate(size);
        out
    }

    fn unpack(&mut self, data: &[u8], size: usize) -> Vec<u8> {
        let mut out = vec![0; size];
        let size = libdeflater::Decompressor::new().zlib_decompress(data, &mut out).unwrap();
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

    fn pack(&mut self, data: &[u8], level: u8) -> Vec<u8> {
        let mut c = Compress::new(Compression::new(level.into()), true);
        let mut out = Vec::with_capacity(data.len() + data.len() / 1000 + 64);
        let status = c.compress_vec(data, &mut out, FlushCompress::Finish).unwrap();
        assert_eq!(status, flate2::Status::StreamEnd);
        out
    }

    fn unpack(&mut self, data: &[u8], size: usize) -> Vec<u8> {
        let mut out = Vec::with_capacity(size + 1);
        let status = Decompress::new(true).decompress_vec(data, &mut out, FlushDecompress::Finish).unwrap();
        assert_eq!(status, flate2::Status::StreamEnd);
        out
    }
}

struct Miniz;

impl Codec for Miniz {
    fn name(&self) -> &'static str {
        "miniz_oxide"
    }

    fn pack(&mut self, data: &[u8], level: u8) -> Vec<u8> {
        miniz_oxide::deflate::compress_to_vec_zlib(data, level)
    }

    fn unpack(&mut self, data: &[u8], _: usize) -> Vec<u8> {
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

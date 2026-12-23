import json
import struct
import sys
import time
import zlib


def read(name):
    with open(f"{sys.argv[1]}/{name}.bin", "rb") as file:
        inputs = []
        for _ in range(struct.unpack("<I", file.read(4))[0]):
            size, length = struct.unpack("<II", file.read(8))
            inputs.append((file.read(size), file.read(length)))
        return inputs


def measure(call):
    start = time.perf_counter()
    while time.perf_counter() - start < 0.2:
        call()
    samples = []
    while len(samples) < 7 or (sum(samples) < 400 and len(samples) < 1000):
        start = time.perf_counter()
        call()
        samples.append((time.perf_counter() - start) * 1000)
    return sorted(samples)[len(samples) // 2]


def main():
    groups = {name: read(name) for name in ("large", "small")}
    rows = []

    def add(task, ms, size=0):
        rows.append({"library": "zlib", "task": task, "ms": ms, "bytes": size})

    for kind, bits in (("zlib", 15), ("raw", -15)):
        for name, inputs in groups.items():
            # A raw stream is a zlib stream without its header and checksum.
            pairs = [(data, packed[2:-4] if bits < 0 else packed) for data, packed in inputs]
            assert all(zlib.decompress(packed, bits) == data for data, packed in pairs)
            add(f"{kind} inflate {name}", measure(lambda: [zlib.decompress(packed, bits) for _, packed in pairs]))
        for name, level in (("large", 1), ("large", 6), ("large", 9), ("small", 6)):
            if bits < 0 and level != 6:
                continue
            inputs = groups[name]
            size = sum(len(zlib.compress(data, level, bits)) for data, _ in inputs)
            ms = measure(lambda: [zlib.compress(data, level, bits) for data, _ in inputs])
            add(f"{kind} deflate {name} {level}", ms, size)
    print(json.dumps(rows))


main()

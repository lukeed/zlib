package main

import (
	"bytes"
	"compress/flate"
	"compress/zlib"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"slices"
	"time"

	fastflate "github.com/klauspost/compress/flate"
	fast "github.com/klauspost/compress/zlib"
)

type input struct{ data, packed []byte }

type row struct {
	Library string  `json:"library"`
	Task    string  `json:"task"`
	Ms      float64 `json:"ms"`
	Bytes   int     `json:"bytes"`
}

type task struct {
	group string
	level int
}

type codec struct {
	name   string
	pack   func(data []byte, level int) []byte
	unpack func(data []byte, size int) []byte
}

func main() {
	groups := map[string][]input{"large": read("large"), "small": read("small")}
	rows := []row{}
	for _, f := range []struct {
		name   string
		codecs []codec
		tasks  []task
	}{
		{"zlib", []codec{standard(), klauspost()}, []task{{"large", 1}, {"large", 6}, {"large", 9}, {"small", 6}}},
		{"raw", []codec{standardRaw(), klauspostRaw()}, []task{{"large", 6}, {"small", 6}}},
	} {
		for _, c := range f.codecs {
			for _, group := range []string{"large", "small"} {
				inputs := groups[group]
				packed := make([][]byte, len(inputs))
				for n, i := range inputs {
					packed[n] = i.packed
					if f.name == "raw" {
						// A raw stream is a zlib stream without its header and checksum.
						packed[n] = i.packed[2 : len(i.packed)-4]
					}
					check(bytes.Equal(c.unpack(packed[n], len(i.data)), i.data), c.name)
				}
				ms := measure(func() {
					for n, i := range inputs {
						c.unpack(packed[n], len(i.data))
					}
				})
				rows = append(rows, row{c.name, f.name + " inflate " + group, ms, 0})
			}
			for _, t := range f.tasks {
				inputs := groups[t.group]
				total := 0
				for _, i := range inputs {
					output := c.pack(i.data, t.level)
					total += len(output)
					check(bytes.Equal(f.codecs[0].unpack(output, len(i.data)), i.data), c.name)
				}
				ms := measure(func() {
					for _, i := range inputs {
						c.pack(i.data, t.level)
					}
				})
				rows = append(rows, row{c.name, fmt.Sprintf("%s deflate %s %d", f.name, t.group, t.level), ms, total})
			}
		}
	}
	must(json.NewEncoder(os.Stdout).Encode(rows))
}

// All codecs reuse their state between calls, as a real Go program would.
func standard() codec {
	var reader io.ReadCloser
	writers := map[int]*zlib.Writer{}
	return codec{"compress/flate", func(data []byte, level int) []byte {
		var out bytes.Buffer
		w := writers[level]
		if w == nil {
			w, _ = zlib.NewWriterLevel(&out, level)
			writers[level] = w
		} else {
			w.Reset(&out)
		}
		w.Write(data)
		must(w.Close())
		return out.Bytes()
	}, func(data []byte, size int) []byte {
		if reader == nil {
			r, err := zlib.NewReader(bytes.NewReader(data))
			must(err)
			reader = r
		} else {
			must(reader.(zlib.Resetter).Reset(bytes.NewReader(data), nil))
		}
		return drain(reader, size)
	}}
}

func klauspost() codec {
	var reader io.ReadCloser
	writers := map[int]*fast.Writer{}
	return codec{"klauspost/compress", func(data []byte, level int) []byte {
		var out bytes.Buffer
		w := writers[level]
		if w == nil {
			w, _ = fast.NewWriterLevel(&out, level)
			writers[level] = w
		} else {
			w.Reset(&out)
		}
		w.Write(data)
		must(w.Close())
		return out.Bytes()
	}, func(data []byte, size int) []byte {
		if reader == nil {
			r, err := fast.NewReader(bytes.NewReader(data))
			must(err)
			reader = r
		} else {
			must(reader.(fast.Resetter).Reset(bytes.NewReader(data), nil))
		}
		return drain(reader, size)
	}}
}

func standardRaw() codec {
	var reader io.ReadCloser
	writers := map[int]*flate.Writer{}
	return codec{"compress/flate", func(data []byte, level int) []byte {
		var out bytes.Buffer
		w := writers[level]
		if w == nil {
			w, _ = flate.NewWriter(&out, level)
			writers[level] = w
		} else {
			w.Reset(&out)
		}
		w.Write(data)
		must(w.Close())
		return out.Bytes()
	}, func(data []byte, size int) []byte {
		if reader == nil {
			reader = flate.NewReader(bytes.NewReader(data))
		} else {
			must(reader.(flate.Resetter).Reset(bytes.NewReader(data), nil))
		}
		return drain(reader, size)
	}}
}

func klauspostRaw() codec {
	var reader io.ReadCloser
	writers := map[int]*fastflate.Writer{}
	return codec{"klauspost/compress", func(data []byte, level int) []byte {
		var out bytes.Buffer
		w := writers[level]
		if w == nil {
			w, _ = fastflate.NewWriter(&out, level)
			writers[level] = w
		} else {
			w.Reset(&out)
		}
		w.Write(data)
		must(w.Close())
		return out.Bytes()
	}, func(data []byte, size int) []byte {
		if reader == nil {
			reader = fastflate.NewReader(bytes.NewReader(data))
		} else {
			must(reader.(fastflate.Resetter).Reset(bytes.NewReader(data), nil))
		}
		return drain(reader, size)
	}}
}

func drain(r io.Reader, size int) []byte {
	out := bytes.NewBuffer(make([]byte, 0, size+bytes.MinRead))
	_, err := out.ReadFrom(r)
	must(err)
	return out.Bytes()
}

func read(name string) []input {
	file, err := os.ReadFile(os.Args[1] + "/" + name + ".bin")
	must(err)
	next := func(n int) []byte {
		part := file[:n]
		file = file[n:]
		return part
	}
	number := func() int { return int(binary.LittleEndian.Uint32(next(4))) }
	inputs := make([]input, number())
	for n := range inputs {
		size, length := number(), number()
		inputs[n] = input{next(size), next(length)}
	}
	return inputs
}

func measure(call func()) float64 {
	for start := time.Now(); ; {
		call()
		if time.Since(start) >= 200*time.Millisecond {
			break
		}
	}
	samples := []time.Duration{}
	total := time.Duration(0)
	for len(samples) < 7 || (total < 400*time.Millisecond && len(samples) < 1000) {
		start := time.Now()
		call()
		ms := time.Since(start)
		samples = append(samples, ms)
		total += ms
	}
	slices.Sort(samples)
	return float64(samples[len(samples)/2]) / 1e6
}

func check(ok bool, name string) {
	if !ok {
		panic(name + " is wrong")
	}
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

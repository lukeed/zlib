/** Node 22 and older cannot parse `import source`. */
export default async () => {
  let { default: load } = await import("./deflate.source.js").catch(
    () => import("./deflate.file.js"),
  );
  return load();
};

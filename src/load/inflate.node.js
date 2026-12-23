/** Node 22 and older cannot parse `import source`. */
export default async () => {
  let { default: load } = await import("./inflate.source.js").catch(
    () => import("./inflate.file.js"),
  );
  return load();
};

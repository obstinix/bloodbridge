const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');

/** GitHub Pages serves files only, so every route is exported as a folder with its own page. */
export default {
  output: 'export',
  basePath: base,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: base },
};

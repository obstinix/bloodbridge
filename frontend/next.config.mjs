const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');

export default {
  output: 'export',
  basePath: base,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: base },
};

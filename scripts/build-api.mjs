import { build } from "esbuild";

const sharedOptions = {
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  target: "node20",
};

const targets = [
  { entry: "server/vercelApp.ts", outfile: "api/_server.mjs" },
  { entry: "server/accountRouter.ts", outfile: "api/_account.mjs" },
  { entry: "server/documentRouter.ts", outfile: "api/_documents.mjs" },
  { entry: "server/musicRouter.ts", outfile: "api/_music.mjs" },
  { entry: "server/resumeRouter.ts", outfile: "api/_resume.mjs" },
];

await Promise.all(
  targets.map((t) =>
    build({
      ...sharedOptions,
      entryPoints: [t.entry],
      outfile: t.outfile,
    })
  )
);

console.log(
  `Built ${targets.length} lazy-loaded Vercel API bundles: ${targets
    .map((t) => t.outfile)
    .join(", ")}`
);

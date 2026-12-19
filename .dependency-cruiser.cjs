// The arrows of docs/architecture/ARCHITECTURE.md ("Dependency rules"), checked by `npm run lint:deps`.
// Each rule is named after what it protects. A new arrow goes into the map first.

/** Any file of ours, as opposed to node_modules and Node built-ins. */
const REPO = "^(api|e2e|packages|scripts|server|web)/";
const TESTS_AND_FIXTURES = "(\\.test\\.tsx?$|/fixtures/)";

const rules = [
  {
    name: "no-circular",
    comment: "Cycles made of type-only imports are allowed: they do not exist at run time.",
    from: {},
    to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
  },

  // ---- packages ----
  {
    name: "core-and-codec-use-no-node-built-ins",
    comment: "INV-3: the pure core runs in the browser. Its tests and fixtures may use Node.",
    from: { path: "^packages/(core|codec)/", pathNot: TESTS_AND_FIXTURES },
    to: { dependencyTypes: ["core"] },
  },
  {
    name: "codec-imports-nothing-in-the-repo",
    from: { path: "^packages/codec/" },
    to: { path: REPO, pathNot: "^packages/codec/" },
  },
  {
    name: "screen-imports-only-api-types",
    from: { path: "^packages/screen/" },
    to: { path: REPO, pathNot: "^packages/(screen|api)/" },
  },
  {
    name: "screen-imports-api-as-types-only",
    from: { path: "^packages/screen/" },
    to: { path: "^packages/api/", dependencyTypesNot: ["type-only"] },
  },
  {
    name: "core-imports-only-codec",
    comment: "INV-3: nothing from web, server or the other packages reaches the pure core.",
    from: { path: "^packages/core/" },
    to: { path: REPO, pathNot: "^packages/(core|codec)/" },
  },
  {
    name: "api-package-imports-only-core",
    from: { path: "^packages/api/" },
    to: { path: REPO, pathNot: "^packages/(api|core)/" },
  },
  {
    name: "core-leaf-modules-import-no-sibling",
    comment: "discover, domains and group import no other module of the core.",
    from: { path: "^packages/core/src/(discover|domains|group)/" },
    to: { path: "^packages/core/src/(discover|domains|diffrun|shrink|group)/", pathNot: "^packages/core/src/$1/" },
  },
  {
    name: "core-shrink-imports-only-domains",
    from: { path: "^packages/core/src/shrink/" },
    to: { path: "^packages/core/src/(discover|diffrun|group)/" },
  },
  {
    name: "core-diffrun-does-not-import-discover",
    from: { path: "^packages/core/src/diffrun/" },
    to: { path: "^packages/core/src/discover/" },
  },

  // ---- server ----
  {
    name: "server-imports-only-api-and-screen",
    comment: "server/ and web/ meet only through packages/api and packages/screen.",
    from: { path: "^server/" },
    to: { path: REPO, pathNot: "^(server|packages/(api|screen))/" },
  },
  {
    name: "vercel-function-only-calls-the-server-entry",
    from: { path: "^api/" },
    to: { pathNot: "^server/src/index\\.ts$" },
  },
  {
    name: "server-side-imports-packages-by-relative-path",
    comment:
      "The Vercel Node builder compiles each .ts file to .js in place, so a package name whose " +
      '"exports" points at a .ts file does not load in the function. The web may use the names.',
    from: { path: "^(api|server|packages/(api|screen|core|codec))/" },
    to: { dependencyTypes: ["aliased-workspace"] },
  },

  // ---- web ----
  {
    name: "nothing-outside-web-imports-web",
    comment: "INV-1: the bundler and the sandbox stay in web/. Server, scripts and packages never load PR code.",
    from: { pathNot: "^web/" },
    to: { path: "^web/" },
  },
  {
    name: "web-meets-the-repo-only-through-packages",
    from: { path: "^web/" },
    to: { path: "^(api|e2e|scripts|server)/" },
  },
  {
    name: "only-the-entry-imports-screens",
    comment: "Nothing imports web/src/screens, except main.tsx, which mounts them.",
    from: { pathNot: "^web/src/(screens/|main\\.tsx$)" },
    to: { path: "^web/src/screens/" },
  },
  {
    name: "screens-reach-adapters-only-through-pipeline",
    from: { path: "^web/src/screens/" },
    to: { path: "^web/(sandbox|src/(github|bundle|sandbox))/" },
  },
  {
    name: "views-import-only-screen-codec-core",
    from: { path: "^web/src/views/" },
    to: { path: ["^web/sandbox/", "^web/src/(?!(views|styles)/)", "^packages/(?!(screen|codec|core)/)"] },
  },
  {
    name: "flag-imports-only-codec-core",
    from: { path: "^web/src/flag/" },
    to: { path: ["^web/sandbox/", "^web/src/(?!flag/)", "^packages/(?!(codec|core)/)"] },
  },
  {
    name: "pipeline-imports-only-adapters-api-screen-core",
    from: { path: "^web/src/pipeline/" },
    to: {
      path: ["^web/sandbox/", "^web/src/(?!(pipeline|github|bundle|sandbox)/)", "^packages/(?!(api|screen|core)/)"],
    },
  },
  {
    name: "adapters-import-only-core-and-codec",
    comment: "github, bundle and sandbox are edges: they know the core's ports, not the pipeline or the UI.",
    from: { path: "^web/src/(github|bundle|sandbox)/" },
    to: { path: ["^web/src/(?!(github|bundle|sandbox)/)", "^packages/(?!(core|codec)/)"] },
  },
  {
    name: "web-edges-import-only-types-from-core",
    comment: "views, flag, github, bundle and sandbox use the core's types. Only the pipeline runs the core.",
    from: { path: "^web/src/(views|flag|github|bundle|sandbox)/" },
    to: { path: "^packages/core/", dependencyTypesNot: ["type-only"] },
  },

  // ---- everywhere ----
  {
    name: "packages-are-imported-through-their-index",
    comment: "One entry per module: outside a package only its src/index.ts is visible.",
    from: { path: "^(packages/[^/]+|[^/]+)/" },
    to: {
      path: "^packages/[^/]+/",
      // The core's fixtures entry serves the web's unit tests too; no-fixtures-in-prod keeps it out of everything else.
      pathNot: ["^$1/", "^packages/[^/]+/src/index\\.ts$", "^packages/core/src/fixtures/index\\.ts$"],
    },
  },
  {
    name: "modules-are-imported-through-their-index",
    comment: "One entry per module in web/src, server/src and packages/core/src. Style sheets have no index.",
    from: { path: "^(web/src|server/src|packages/core/src)/([^/]+)" },
    to: { path: "^$1/[^/]+/", pathNot: ["^$1/$2/", "^$1/[^/]+/index\\.tsx?$", "^web/src/styles/"] },
  },
  {
    name: "no-fixtures-in-prod",
    comment: "INV-13: files under fixtures/ are imported by tests only.",
    from: { pathNot: TESTS_AND_FIXTURES },
    to: { path: "/fixtures/" },
  },
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: rules.map((rule) => ({ severity: "error", ...rule })),
  options: {
    doNotFollow: { path: "node_modules" },
    // web/dist is the build output: its chunks import each other in cycles.
    exclude: { path: ["(^|/)\\.spike/", "^web/dist/"] },
    // Type-only imports count as dependencies too.
    tsPreCompilationDeps: true,
    // Reads the root package.json next to each workspace's own, so that an import by
    // workspace name is recognised as one (server-side-imports-packages-by-relative-path).
    combinedDependencies: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "default"],
    },
  },
};

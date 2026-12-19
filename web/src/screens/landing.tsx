// Landing: the question, the link field, the gallery of examples, how it works and its limits.
import { ArrowRight, ExternalLink, Quote, Split, Terminal } from "lucide-react";
import { useContext, useState } from "react";
import type { FormEvent } from "react";
import { HeroTracks } from "../styles/tracks.tsx";
import { formatCount } from "../views/index.ts";
import { parsePrUrl } from "../pipeline/index.ts";
import type { GalleryTile } from "../pipeline/index.ts";
import { NavContext, RouteLink } from "./route.tsx";

const STEPS = [
  "Reads the pull request and its changed files at the fork point and at the head.",
  "Finds the exported functions whose code changed, directly or through code they call.",
  "Builds both versions in your browser and loads them into a sandbox with no network.",
  "Feeds both the same inputs, from the parameter types, the literals in the code and a model's proposals.",
  "Groups the different answers, shrinks each group to its smallest input and checks the PR text for it.",
  "A model picks the views of each function's screen. It never writes a number: every value comes from a run.",
];

const LIMITS = [
  "Only exported functions with plain-value parameters run. A function that reaches for the network, the file system, the page or module state gets a card that says so.",
  "Packages load at the lowest version their range allows, not the lockfile's.",
  "Time zone and locale are your browser's; both are printed with every run.",
  "No change on a thousand inputs is evidence, not proof.",
];

/** What one run gives, beside the question on a wide screen. "How it works" below says the same at every width. */
const GIVES = [
  { Icon: Split, text: "Every change in behaviour, grouped, with the smallest input that shows it." },
  { Icon: Quote, text: "Each change next to what the pull request text says about it: described or unsaid." },
  { Icon: Terminal, text: "A console that runs your own input on both versions." },
];

function LinkForm() {
  const go = useContext(NavContext);
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const pr = parsePrUrl(text);
    setError(pr === null);
    if (pr) go({ pr, fn: null });
  };
  return (
    <form className="link-form" onSubmit={submit} noValidate>
      <label htmlFor="pr-link" className="link-label">
        Pull request link
      </label>
      <div className="link-row">
        <input
          id="pr-link"
          type="url"
          inputMode="url"
          placeholder="github.com/owner/repo/pull/123"
          autoComplete="off"
          spellCheck={false}
          value={text}
          aria-invalid={error}
          aria-describedby="pr-link-error"
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
        />
        <button type="submit" className="btn btn-primary">
          Analyse <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      <p id="pr-link-error" className="link-error" aria-live="polite">
        {error ? "This is not a pull request link" : ""}
      </p>
    </form>
  );
}

function Tile({ tile, index }: { tile: GalleryTile; index: number }) {
  const { ref, verdict } = tile;
  const url = `https://github.com/${ref.owner}/${ref.repo}/pull/${ref.number}`;
  return (
    <li className="tile rise" style={{ animationDelay: `${index * 60}ms` }}>
      <p className="tile-repo mono">
        {ref.owner}/{ref.repo} <span className="faint">#{ref.number}</span>
      </p>
      <h3 className="tile-title">
        <RouteLink route={{ pr: ref, fn: null }} className="tile-link">
          {tile.title}
        </RouteLink>
      </h3>
      <p className="tile-fn faint">
        <code>{tile.fn}</code> · by {tile.author}
      </p>
      <p className="tile-verdict">
        <span className="num">{formatCount(verdict.changes)}</span> {verdict.changes === 1 ? "change" : "changes"}
        {": "}
        <span className="num">{formatCount(verdict.described)}</span> described,{" "}
        <span className={verdict.unsaid > 0 ? "num accent" : "num"}>{formatCount(verdict.unsaid)}</span> unsaid
      </p>
      <a className="tile-gh" href={url} target="_blank" rel="noreferrer">
        On GitHub <ExternalLink size={14} aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </li>
  );
}

export function Landing({ gallery }: { gallery: GalleryTile[] }) {
  return (
    <>
      <section className="hero page" aria-labelledby="hero-title">
        <p className="eyebrow">For pull requests written by AI coding agents</p>
        <h1 id="hero-title" className="hero-title">
          Did this pull request change something <span className="accent">it did not say?</span>
        </h1>
        <p className="hero-sub dim">
          Paste a link. Unsaid runs the old and the new version of each changed function side by side in your browser,
          on many generated inputs, and shows every change in behaviour next to what the pull request says about it.
        </p>
        <LinkForm />
        <aside className="hero-aside" aria-labelledby="hero-aside-title">
          <h2 id="hero-aside-title">What a run gives you</h2>
          <ul>
            {GIVES.map(({ Icon, text }) => (
              <li key={text}>
                <Icon size={18} aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </aside>
        <HeroTracks />
      </section>
      {gallery.length > 0 && (
        <section className="gallery page" aria-labelledby="gallery-title">
          <div className="section-head">
            <h2 id="gallery-title">Examples</h2>
            <p className="dim">Open one: both versions run again in your browser, and no server is needed.</p>
          </div>
          <ul className="tiles">
            {gallery.map((tile, i) => (
              <Tile key={`${tile.ref.owner}/${tile.ref.repo}/${tile.ref.number}`} tile={tile} index={i} />
            ))}
          </ul>
        </section>
      )}
      <section className="how page" id="how" aria-labelledby="how-title">
        <div className="section-head">
          <h2 id="how-title">How it works</h2>
        </div>
        <div className="how-grid">
          <ol className="how-steps">
            {STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="how-limits">
            <h3>Honest limits</h3>
            <ul>
              {LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl py-10">
      <p className="font-mono text-sm text-ink-3">404</p>
      <h1 className="mt-2 text-3xl">This page is not in the notebook</h1>
      <p className="mt-3 text-ink-2">
        The link may be mistyped, or the shared project was deleted. Projects
        are kept on the server until their owner removes them.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/app" className="btn btn-primary">
          Open the calculator
        </Link>
        <Link href="/" className="btn">
          Go to the home page
        </Link>
      </div>
    </div>
  );
}

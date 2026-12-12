import Link from "next/link";

export default function Home() {
  return (
    <section className="max-w-3xl">
      <h1 className="text-3xl">Embodied carbon from your bill of quantities</h1>
      <p className="mt-3 text-ink-2">
        CarbonBOQ reads an Indian construction BOQ, matches each line to a material and a published
        emission factor, and reports embodied carbon by building element and life-cycle stage.
      </p>
      <p className="mt-4">
        <Link href="/app">Open the calculator</Link>
      </p>
    </section>
  );
}

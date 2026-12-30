import { HomeLayout } from 'fumadocs-ui/layouts/home';
import Link from 'next/link';
import { baseOptions } from '@/lib/layout.shared';
import { SITE_DESCRIPTION } from '@/lib/site';

const sections = [
  {
    title: 'Getting Started',
    href: '/docs/getting-started',
    text: 'Scaffold a site in one command.',
  },
  { title: 'Packages', href: '/docs/packages', text: 'Every @substrate-platform package.' },
  { title: 'Guides', href: '/docs/guides', text: 'Security headers, SEO, env, deploy.' },
  { title: 'Architecture', href: '/docs/architecture', text: 'Boundaries, lifecycle, publishing.' },
];

export default function HomePage() {
  return (
    <HomeLayout {...baseOptions()}>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-6 py-20">
        <div className="flex flex-col gap-4">
          <h1 className="font-bold text-4xl tracking-tight md:text-5xl">
            The foundation you build a site on.
          </h1>
          <p className="max-w-2xl text-fd-muted-foreground text-lg">{SITE_DESCRIPTION}</p>
          <div className="flex gap-3">
            <Link
              href="/docs"
              className="rounded-full bg-fd-primary px-5 py-2 font-medium text-fd-primary-foreground text-sm"
            >
              Read the docs
            </Link>
            <Link
              href="/docs/getting-started"
              className="rounded-full border px-5 py-2 font-medium text-sm"
            >
              Quick start
            </Link>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {sections.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="rounded-xl border bg-fd-card p-5 transition-colors hover:bg-fd-accent"
            >
              <h2 className="font-semibold">{s.title}</h2>
              <p className="text-fd-muted-foreground text-sm">{s.text}</p>
            </Link>
          ))}
        </div>
      </main>
    </HomeLayout>
  );
}

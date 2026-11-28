import { type ReactNode } from 'react';
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  ArrowDown,
  ArrowRight,
  Braces,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Layers3,
  PackageCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

function Home() {
  const [manager, setManager] = useState<'npm' | 'pnpm' | 'yarn'>('npm');
  const [copied, setCopied] = useState(false);
  const installCommand = manager === 'npm'
    ? 'npm install'
    : manager === 'pnpm'
      ? 'pnpm install'
      : 'yarn';

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(installCommand);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="min-h-[100dvh] overflow-hidden bg-background">
      <div className="relative">
        <div aria-hidden="true" className="grid-paper pointer-events-none absolute inset-x-0 top-0 h-[760px]" />
        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <a href="#top" className="group flex items-center gap-2.5" data-testid="link-home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-foreground text-background transition-transform group-hover:-rotate-6">
              <Braces size={19} strokeWidth={2.2} />
            </span>
            <span className="font-serif text-[17px] font-extrabold tracking-[-0.055em]">starter<span className="text-primary">/</span></span>
          </a>
          <nav className="hidden items-center gap-8 text-[13px] font-medium text-muted-foreground md:flex" aria-label="Main navigation">
            <a href="#included" className="transition-colors hover:text-foreground" data-testid="link-included">What’s inside</a>
            <a href="#quickstart" className="transition-colors hover:text-foreground" data-testid="link-quickstart">Quick start</a>
          </nav>
          <a href="#quickstart" className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-[12px] font-semibold text-foreground shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40" data-testid="link-get-started">
            Get started <ArrowRight size={14} />
          </a>
        </header>

        <section id="top" className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 sm:pt-20 lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-24">
          <div className="animate-rise-in">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/[0.055] px-3 py-1.5 text-[11px] font-semibold tracking-[0.02em] text-primary">
              <Sparkles size={13} strokeWidth={2.2} />
              A better place to begin
            </div>
            <h1 className="max-w-[650px] font-serif text-[clamp(3.35rem,7.5vw,6.5rem)] font-extrabold leading-[.94] tracking-[-0.075em] text-foreground">
              A clean slate.<br />
              <span className="relative inline-block">
                Already wired.
                <span className="absolute -bottom-1 left-1 right-2 -z-10 h-[17%] rotate-[-1.5deg] bg-accent/80" />
              </span>
            </h1>
            <p className="mt-7 max-w-[470px] text-[16px] leading-7 text-muted-foreground sm:text-[17px]">
              The useful parts are in place. React, Tailwind, routing, and a little room to make it yours.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <a href="#quickstart" className="group inline-flex items-center gap-2.5 rounded-full bg-primary px-5 py-3.5 text-[13px] font-semibold text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md" data-testid="link-start-building">
                Start building <ArrowRight className="transition-transform group-hover:translate-x-1" size={16} />
              </a>
              <a href="#included" className="inline-flex items-center gap-2 rounded-full px-4 py-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary" data-testid="link-explore">
                Take a look <ArrowDown size={15} />
              </a>
            </div>
            <div className="mt-10 flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
              <span className="flex -space-x-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-[#d9e4c9] text-primary"><Check size={12} /></span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-[#e8d8c4] text-foreground"><Code2 size={12} /></span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-[#d7e1e0] text-foreground"><Zap size={12} /></span>
              </span>
              Just the essentials. No ceremony.
            </div>
          </div>

          <div className="animate-rise-in delay-2 relative mx-auto w-full max-w-[590px] lg:ml-auto lg:mr-0">
            <div className="absolute -right-4 -top-5 z-20 hidden -rotate-3 items-center gap-2 rounded-lg border border-border/80 bg-card px-3 py-2 text-[10px] font-medium text-muted-foreground shadow-sm sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#70a47a]" />
              Ready when you are
            </div>
            <div className="overflow-hidden rounded-[18px] border border-[#333a39] bg-[#202725] shadow-[0_28px_80px_rgba(31,39,36,.23)]">
              <div className="flex items-center justify-between border-b border-white/[0.09] px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d57e68]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d4b66d]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#7ca67e]" />
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[#aab4ad]">
                  <Terminal size={13} />
                  project / src / App.tsx
                </div>
                <span className="font-mono text-[10px] text-[#839089]">TSX</span>
              </div>
              <div className="grid grid-cols-[40px_1fr] px-4 py-5 font-mono text-[11px] leading-[2.05] sm:px-6 sm:py-7 sm:text-[12px]">
                <div className="select-none pr-4 text-right text-[#64716b]">1<br />2<br />3<br />4<br />5<br />6<br />7</div>
                <div className="overflow-hidden whitespace-nowrap text-[#d8e0d8]">
                  <div><span className="text-[#c5a7d7]">import</span> {'{'} <span className="text-[#b7cf91]">useState</span> {'}'} <span className="text-[#c5a7d7]">from</span> <span className="text-[#d9b17b]">'react'</span>;</div>
                  <div><span className="text-[#c5a7d7]">import</span> {'{'} <span className="text-[#b7cf91]">ArrowRight</span> {'}'} <span className="text-[#c5a7d7]">from</span> <span className="text-[#d9b17b]">'lucide-react'</span>;</div>
                  <div>&nbsp;</div>
                  <div><span className="text-[#c5a7d7]">export default function</span> <span className="text-[#8fb9c0]">App</span>() {'{'}</div>
                  <div>&nbsp;&nbsp;<span className="text-[#c5a7d7]">return</span> (</div>
                  <div>&nbsp;&nbsp;&nbsp;&nbsp;&lt;<span className="text-[#c8a2ca]">main</span> <span className="text-[#b7cf91]">className</span>=<span className="text-[#d9b17b]">"your-next-idea"</span>&gt;</div>
                  <div>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Let’s make something useful.</div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-white/[0.08] bg-black/10 px-5 py-3.5">
                <span className="flex items-center gap-2 text-[10px] text-[#aab4ad]"><span className="h-1.5 w-1.5 rounded-full bg-[#8ab48c]" /> all systems ready</span>
                <span className="font-mono text-[10px] text-[#84918a]">Ln 7, Col 31</span>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-5 -z-10 h-32 w-32 rounded-full bg-accent/60 blur-2xl" />
            <div className="absolute -right-8 bottom-12 -z-10 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          </div>
        </section>

        <div className="border-y border-border/80 bg-card/50">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-5 text-[11px] font-medium text-muted-foreground sm:gap-x-12 sm:px-8 lg:px-12">
            <span className="uppercase tracking-[.15em] text-[9px] text-muted-foreground/75">The foundation</span>
            <span className="flex items-center gap-2"><Braces size={14} className="text-primary" /> React</span>
            <span className="flex items-center gap-2"><Layers3 size={14} className="text-primary" /> Tailwind CSS</span>
            <span className="flex items-center gap-2"><ArrowRight size={14} className="text-primary" /> Wouter routing</span>
            <span className="flex items-center gap-2"><PackageCheck size={14} className="text-primary" /> TypeScript</span>
          </div>
        </div>
      </div>

      <section id="included" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
        <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <div className="animate-rise-in">
            <p className="mb-4 text-[10px] font-bold uppercase tracking-[.19em] text-primary">Less setup, more making</p>
            <h2 className="max-w-[400px] font-serif text-4xl font-bold leading-[1.04] tracking-[-.06em] sm:text-[52px]">The boring bits,<br />already handled.</h2>
            <p className="mt-5 max-w-[360px] text-sm leading-6 text-muted-foreground">A small, readable foundation that stays out of your way and makes the next step obvious.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <article className="group rounded-2xl border border-border/80 bg-card p-6 transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-sm" data-testid="feature-card-react">
              <div className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-[#e6edda] text-primary"><Code2 size={19} /></div>
              <h3 className="font-serif text-[17px] font-bold tracking-[-.03em]">A real React app</h3>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">Components, TypeScript, and a clear entry point. Start changing things right away.</p>
              <div className="mt-5 font-mono text-[10px] text-muted-foreground">src/App.tsx</div>
            </article>
            <article className="group rounded-2xl border border-border/80 bg-card p-6 transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-sm sm:translate-y-7" data-testid="feature-card-styles">
              <div className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0e7d8] text-[#9c7542]"><Layers3 size={19} /></div>
              <h3 className="font-serif text-[17px] font-bold tracking-[-.03em]">Styles with a system</h3>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">Tailwind is ready, with theme tokens you can tune to your own taste.</p>
              <div className="mt-5 font-mono text-[10px] text-muted-foreground">src/index.css</div>
            </article>
            <article className="group rounded-2xl border border-border/80 bg-card p-6 transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-sm" data-testid="feature-card-routing">
              <div className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-[#e0e9e7] text-[#47716b]"><ArrowRight size={19} /></div>
              <h3 className="font-serif text-[17px] font-bold tracking-[-.03em]">Routes, without fuss</h3>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">Wouter gives you a tiny router with a sensible home route and a 404 fallback.</p>
              <div className="mt-5 font-mono text-[10px] text-muted-foreground">src/App.tsx</div>
            </article>
            <article className="group rounded-2xl border border-border/80 bg-card p-6 transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-sm sm:translate-y-7" data-testid="feature-card-icons">
              <div className="mb-8 flex h-10 w-10 items-center justify-center rounded-xl bg-[#eee2ea] text-[#8b5e7c]"><Sparkles size={19} /></div>
              <h3 className="font-serif text-[17px] font-bold tracking-[-.03em]">Small details, included</h3>
              <p className="mt-2 text-[13px] leading-5 text-muted-foreground">Lucide icons, query tooling, and useful UI primitives are already on hand.</p>
              <div className="mt-5 font-mono text-[10px] text-muted-foreground">lucide-react · tanstack</div>
            </article>
          </div>
        </div>
      </section>

      <section id="quickstart" className="relative mx-4 mb-6 overflow-hidden rounded-[26px] bg-[#202725] text-[#edf0e8] sm:mx-8 lg:mx-12">
        <div aria-hidden="true" className="absolute -right-20 -top-32 h-[420px] w-[420px] rounded-full border border-white/[0.08]" />
        <div aria-hidden="true" className="absolute -right-5 -top-16 h-[290px] w-[290px] rounded-full border border-white/[0.08]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-14 sm:px-10 sm:py-16 lg:grid-cols-[1fr_.8fr] lg:items-center lg:px-16 lg:py-20">
          <div>
            <p className="mb-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.19em] text-[#a9c38c]"><Terminal size={14} /> Quick start</p>
            <h2 className="max-w-[480px] font-serif text-4xl font-bold leading-[1.04] tracking-[-.06em] sm:text-[54px]">One install<br />between you and it.</h2>
            <p className="mt-5 max-w-[390px] text-[13px] leading-6 text-[#b1bbb4]">Choose your package manager, install the dependencies, then spin up the dev server.</p>
            <a href="#top" className="mt-7 inline-flex items-center gap-2 text-[12px] font-semibold text-[#d8e5c9] transition-colors hover:text-white" data-testid="link-back-to-top">Back to the top <ChevronRight size={14} /></a>
          </div>
          <div className="rounded-2xl border border-white/[0.1] bg-[#29312e] p-4 shadow-[0_20px_50px_rgba(0,0,0,.15)] sm:p-5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <span className="text-[11px] font-medium text-[#bdc7bf]">Pick your package manager</span>
              <span className="font-mono text-[9px] text-[#839089]">01 / 02</span>
            </div>
            <div className="mt-4 flex gap-1 rounded-lg bg-[#202725] p-1" role="tablist" aria-label="Package manager">
              {(['npm', 'pnpm', 'yarn'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={manager === item}
                  onClick={() => { setManager(item); setCopied(false); }}
                  className={`flex-1 rounded-md px-3 py-2 text-[11px] font-medium transition-colors ${manager === item ? 'bg-[#414b45] text-[#f2f2e9]' : 'text-[#8f9b93] hover:text-[#dce2d9]'}`}
                  data-testid={`button-manager-${item}`}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-white/[0.09] bg-[#1d2421] px-3.5 py-3">
              <div className="flex items-center gap-3 font-mono text-[11px] sm:text-[12px]">
                <span className="text-[#92b87c]">$</span>
                <span data-testid="text-install-command">{installCommand}</span>
              </div>
              <button type="button" onClick={copyCommand} aria-label={copied ? 'Command copied' : 'Copy install command'} className="flex h-8 w-8 items-center justify-center rounded-md text-[#aeb9b0] transition-colors hover:bg-white/10 hover:text-white" data-testid="button-copy-command">
                {copied ? <Check size={14} className="text-[#a9c38c]" /> : <Copy size={14} />}
              </button>
            </div>
            <div className="mt-3 rounded-lg bg-[#1d2421] px-3.5 py-3 font-mono text-[11px] sm:text-[12px]">
              <span className="mr-3 text-[#92b87c]">$</span><span className="text-[#dce2d9]">{manager === 'npm' ? 'npm run dev' : manager === 'pnpm' ? 'pnpm dev' : 'yarn dev'}</span>
            </div>
            <p className="mt-4 flex items-center gap-2 text-[10px] text-[#84918a]"><Check size={12} className="text-[#9fbd88]" /> Then open the local URL Vite prints in your terminal.</p>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
        <div className="flex items-center gap-2 font-medium text-foreground"><span className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background"><Braces size={13} /></span> starter<span className="-ml-2 text-primary">/</span></div>
        <p>A starting point, not a finished opinion. Make it yours.</p>
        <a href="#top" className="inline-flex items-center gap-1 font-medium transition-colors hover:text-foreground" data-testid="link-footer-top">Back up <ArrowDown size={12} className="rotate-180" /></a>
      </footer>
    </main>
  );
}

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

import Link from 'next/link'

const HERO_IMAGE =
  'https://kualakampar.pelalawankab.go.id/upload/img_galeri/Lorem-Ipsum-alternatives.png'

const WHY_CHOOSE_US = [
  {
    title: 'Lorem Ipsum Dolor',
    description:
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio. Praesent libero. Sed cursus ante dapibus diam.',
  },
  {
    title: 'Consectetur Adipiscing',
    description:
      'Sed nisi. Nulla quis sem at nibh elementum imperdiet. Duis sagittis ipsum. Praesent mauris. Fusce nec tellus sed augue.',
  },
  {
    title: 'Integer Nec Odio',
    description:
      'Mauris massa. Vestibulum lacinia arcu eget nulla. Class aptent taciti sociosqu ad litora torquent per conubia nostra.',
  },
  {
    title: 'Praesent Libero Sed',
    description:
      'Curabitur sodales ligula in libero. Sed dignissim lacinia nunc. Curabitur tortor. Pellentesque nibh. Aenean quam.',
  },
]

export default function BerandaPage() {
  return (
    <section className="w-full space-y-6">
      {/* HERO */}
      <div
        className="relative isolate overflow-hidden rounded-2xl border border-slate-800 bg-cover bg-center min-h-[480px] sm:min-h-[600px] flex items-center justify-center px-4 py-16"
        style={{ backgroundImage: `url(${HERO_IMAGE})` }}
      >
        {/* overlay gelap */}
        <div className="absolute inset-0 -z-10 bg-slate-950/70" />

        <div className="flex max-w-3xl flex-col items-center gap-5 text-center">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path d="M5 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M7 3v18M17 21V3c-2 1-4 4-4 8 0 2 1 3 4 3" />
            </svg>
            Lorem Ipsum
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight text-white text-balance">
            NAMA USAHA
          </h1>

          <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-200">
            Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do
            eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim
            ad minim veniam, quis nostrud exercitation.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors" href="/katalogproduk">
              Lihat Katalog Produk
            </Link>

            <Link className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors" href="/promo">
              Cek Promo
            </Link>
          </div>
        </div>
      </div>

      {/* KENAPA MEMILIH KAMI */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="max-w-2xl space-y-2">
          <span className="text-xs font-mono uppercase tracking-wider text-teal-400">
            Lorem Ipsum
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Kenapa Memilih Kami?
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec
            odio. Praesent libero. Sed cursus ante dapibus diam.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WHY_CHOOSE_US.map((item, idx) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-800 bg-slate-950/80 p-5 space-y-2.5"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/15 text-xs font-mono font-bold text-teal-300 border border-teal-500/30">
                0{idx + 1}
              </span>
              <h3 className="text-base font-bold text-white">{item.title}</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* FOOTER */}
      <footer className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
          <div className="space-y-2.5">
            <h3 className="text-base font-bold text-white">Lorem Ipsum</h3>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do
              eiusmod tempor incididunt ut labore et dolore magna aliqua.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-mono uppercase tracking-wider text-teal-400">
              Lorem Ipsum
            </h4>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-400">
              <li>Lorem ipsum dolor</li>
              <li>Sit amet consectetur</li>
              <li>Adipiscing elit sed</li>
              <li>Eiusmod tempor</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-mono uppercase tracking-wider text-teal-400">
              Dolor Sit Amet
            </h4>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-400">
              <li>Ut labore et dolore</li>
              <li>Magna aliqua enim</li>
              <li>Ad minim veniam</li>
              <li>Quis nostrud exer</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-mono uppercase tracking-wider text-teal-400">
              Consectetur
            </h4>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer
              nec odio praesent libero.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-slate-500">
          <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>
          <p>Lorem ipsum • Dolor sit amet</p>
        </div>
      </footer>
    </section>
  )
}
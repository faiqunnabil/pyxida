import { createFileRoute, Link } from '@tanstack/react-router'
import { getVerificationOverview } from '../catalog.functions'
import { dateLabel } from '../components/catalog'
import { pick, translate, useLocale } from '../i18n'

export const Route = createFileRoute('/verification')({
  head: ({ match }) => ({
    meta: [{ title: `${pick(match.context.locale, 'Sources and Verification', 'Sumber dan Verifikasi')} | Pyxida` }],
  }),
  loader: () => getVerificationOverview(),
  component: Method,
})

function Method() {
  const { intervalMinutes, lastRun, quietSources } = Route.useLoaderData()
  const locale = useLocale()
  const t = (text: string) => translate(locale, text)
  const interval =
    intervalMinutes % 60 === 0
      ? pick(locale, intervalMinutes === 60 ? '1 hour' : `${intervalMinutes / 60} hours`, `${intervalMinutes / 60} jam`)
      : pick(locale, `${intervalMinutes} minutes`, `${intervalMinutes} menit`)
  return (
    <main className="wrap detail method-page" id="main" tabIndex={-1}>
      <Link className="breadcrumb" to="/">
        {t('Catalogue')}
      </Link>
      <h1>{t('Sources and verification')}</h1>
      <p className="method-intro">
        {pick(
          locale,
          'Pyxida checks official job boards, university offices, and program websites. Each listing links to the pages the worker used to verify it.',
          'Pyxida memeriksa papan lowongan resmi, kantor universitas, dan situs program. Setiap listing menautkan halaman yang dipakai worker untuk memverifikasinya.',
        )}
      </p>
      {lastRun && (
        <section className="run-overview" aria-labelledby="run-title">
          <h2 id="run-title">{t('Latest recorded crawl')}</h2>
          <p>
            <time dateTime={new Date(lastRun.finishedAt).toISOString()}>
              {dateLabel(lastRun.finishedAt, true, locale)}
            </time>{' '}
            {t('Jakarta time')}
          </p>
          <dl className="run-stats">
            <div>
              <dt>{t('Sources checked')}</dt>
              <dd>{lastRun.checked}</dd>
            </div>
            <div>
              <dt>{t('Sources reached')}</dt>
              <dd>{lastRun.responded}</dd>
            </div>
            <div>
              <dt>{t('Candidates found')}</dt>
              <dd>{lastRun.discovered}</dd>
            </div>
            <div>
              <dt>{t('Passed verification')}</dt>
              <dd>{lastRun.verified}</dd>
            </div>
            {lastRun.durationMinutes !== null && (
              <div>
                <dt>{t('Crawl duration')}</dt>
                <dd>
                  {lastRun.durationMinutes} {t('min')}
                </dd>
              </div>
            )}
          </dl>
          {lastRun.slowestSources.length > 0 && (
            <details className="quiet-sources">
              <summary>{t('Slowest sources in this crawl')}</summary>
              <ul>
                {lastRun.slowestSources.map((item) => (
                  <li key={item.source}>
                    <code>{item.source}</code> · {item.seconds} s
                  </li>
                ))}
              </ul>
            </details>
          )}
          {quietSources.length > 0 && (
            <details className="quiet-sources">
              <summary>
                {pick(
                  locale,
                  `${quietSources.length} ${quietSources.length === 1 ? 'source has' : 'sources have'} passed no listings in recent crawls`,
                  `${quietSources.length} sumber tidak menghasilkan listing di crawl terakhir`,
                )}
              </summary>
              <ul>
                {quietSources.map((item) => (
                  <li key={item.source}>
                    <code>{item.source}</code> · {item.runs} crawl{locale === 'en' && item.runs !== 1 ? 's' : ''} ·{' '}
                    {item.reason ?? t('no open listings found')}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      {locale === 'id' ? (
        <IndonesianMethod interval={interval} />
      ) : (
        <dl className="method-list">
          <div>
            <dt>Where listings come from</dt>
            <dd>
              Indonesian sources include{' '}
              <a href="https://international.ui.ac.id/studex-opportunities/">Universitas Indonesia</a>,{' '}
              <a href="https://oia.ugm.ac.id/category/exchange-program/">Universitas Gadjah Mada</a>, and employer job
              boards explicitly listing Indonesia as a location, such as{' '}
              <a href="https://jobs.lever.co/coins">Coins.ph</a>. International sources include employer boards hosted
              by <a href="https://docs.greenhouse.io/job-board.html">Greenhouse</a> and{' '}
              <a href="https://github.com/lever/postings-api">Lever</a>, plus official programme sites such as{' '}
              <a href="https://asiacampus.utah.edu/apply/exchange-students/">University of Utah Asia Campus</a> and{' '}
              <a href="https://apricot.net/?lang=en">APRICOT</a>. Indonesian scholarship providers include{' '}
              <a href="https://pmb.ums.ac.id/program/magister/">Universitas Muhammadiyah Surakarta</a>,{' '}
              <a href="https://smb.telkomuniversity.ac.id/">Telkom University</a>, and{' '}
              <a href="https://isrsf.org/">the Indonesian Scholarship and Research Support Foundation</a>. Structured
              feeds add Indonesian roles from <a href="https://www.kalibrr.com/">Kalibrr</a>, open capture-the-flag
              contests from <a href="https://ctftime.org/">CTFtime</a>, and conference calls for papers from{' '}
              <a href="https://github.com/tech-conferences/conference-data">confs.tech</a>.
            </dd>
          </div>
          <div>
            <dt>How new editions are found</dt>
            <dd>
              The worker follows programme links published by providers such as{' '}
              <a href="https://jobs.lever.co/palantir">Palantir</a> and{' '}
              <a href="https://careers.cern/programmes/summer-studentship/">CERN</a>. It also checks recurring
              scholarship pages for updated application dates. Each edition goes through the same verification checks.
              For Other Opportunities, the worker checks research announcements from{' '}
              <a href="https://lppm.unand.ac.id/pengumuman/">Universitas Andalas</a> and{' '}
              <a href="https://lp2m.unhas.ac.id/">Universitas Hasanuddin</a>. Competition sources include{' '}
              <a href="https://techcomfest.ukmpcc.org/">Techcomfest</a>,{' '}
              <a href="https://league.gdgocipb.com/">Tech League</a>,{' '}
              <a href="https://hackathon.makassarkota.go.id/">Makassar Hackathon</a>, and{' '}
              <a href="https://tri.sv.ugm.ac.id/category/lomba-seminar/">UGM’s competition directory</a>.
            </dd>
          </div>
          <div>
            <dt>What the worker checks</dt>
            <dd>
              The worker reads public feeds and pages, matches the title or ID to the official record, and follows the
              application link through approved HTTPS domains and paths. It checks registration status, deadlines, and
              warning signs such as recruitment fees. It skips blocked pages and listings it cannot confirm.
            </dd>
          </div>
          <div>
            <dt>Rules and evidence</dt>
            <dd>
              Rules and HTTP checks decide whether a listing is published. Each listing shows which checks passed and
              when. Confirm availability and eligibility with the organizer before you apply.
            </dd>
          </div>
          <div>
            <dt>How AI is used</dt>
            <dd>
              When the server has an OpenRouter key, a language model reads official programme pages such as{' '}
              <a href="https://www.chevening.org/scholarships/">Chevening</a> and{' '}
              <a href="https://www.outreachy.org/apply/">Outreachy</a> and points to the deadline sentence and
              application link. Pyxida publishes the call only if that sentence appears word for word on the page, the
              date parses to the same day, and the link is one the page itself offers. The model also confirms an
              employment type the employer did not label, again only from an exact quote, and with a paid model it
              reviews every listing for closure notices or fee requests. Once a week it searches the web for new
              official sources; only sites on restricted institutional domains are crawled automatically. The{' '}
              <Link to="/assistant">assistant</Link> answers from the current catalogue only.
            </dd>
          </div>
          <div>
            <dt>Refresh schedule</dt>
            <dd>
              The worker starts a check when it starts, then waits {interval} after each run. The catalogue hides
              listings after their deadline or after 24 hours without a successful verification.
            </dd>
          </div>
        </dl>
      )}
    </main>
  )
}

function IndonesianMethod({ interval }: { interval: string }) {
  return (
    <dl className="method-list">
      <div>
        <dt>Asal listing</dt>
        <dd>
          Sumber Indonesia mencakup{' '}
          <a href="https://international.ui.ac.id/studex-opportunities/">Universitas Indonesia</a>,{' '}
          <a href="https://oia.ugm.ac.id/category/exchange-program/">Universitas Gadjah Mada</a>, dan papan lowongan
          perusahaan yang secara eksplisit mencantumkan Indonesia sebagai lokasi, seperti{' '}
          <a href="https://jobs.lever.co/coins">Coins.ph</a>. Sumber internasional mencakup papan lowongan perusahaan di{' '}
          <a href="https://docs.greenhouse.io/job-board.html">Greenhouse</a> dan{' '}
          <a href="https://github.com/lever/postings-api">Lever</a>, serta situs program resmi seperti{' '}
          <a href="https://asiacampus.utah.edu/apply/exchange-students/">University of Utah Asia Campus</a> dan{' '}
          <a href="https://apricot.net/?lang=en">APRICOT</a>. Penyedia beasiswa Indonesia mencakup{' '}
          <a href="https://pmb.ums.ac.id/program/magister/">Universitas Muhammadiyah Surakarta</a>,{' '}
          <a href="https://smb.telkomuniversity.ac.id/">Telkom University</a>, dan{' '}
          <a href="https://isrsf.org/">Indonesian Scholarship and Research Support Foundation</a>. Feed terstruktur
          menambahkan lowongan Indonesia dari <a href="https://www.kalibrr.com/">Kalibrr</a>, kompetisi capture-the-flag
          dari <a href="https://ctftime.org/">CTFtime</a>, dan call for papers konferensi dari{' '}
          <a href="https://github.com/tech-conferences/conference-data">confs.tech</a>.
        </dd>
      </div>
      <div>
        <dt>Cara menemukan edisi baru</dt>
        <dd>
          Worker mengikuti tautan program yang diterbitkan penyedia seperti{' '}
          <a href="https://jobs.lever.co/palantir">Palantir</a> dan{' '}
          <a href="https://careers.cern/programmes/summer-studentship/">CERN</a>. Worker juga memeriksa halaman beasiswa
          berkala untuk tanggal pendaftaran terbaru. Setiap edisi melewati pengecekan verifikasi yang sama. Untuk
          Peluang Lainnya, worker memeriksa pengumuman riset dari{' '}
          <a href="https://lppm.unand.ac.id/pengumuman/">Universitas Andalas</a> dan{' '}
          <a href="https://lp2m.unhas.ac.id/">Universitas Hasanuddin</a>. Sumber kompetisi mencakup{' '}
          <a href="https://techcomfest.ukmpcc.org/">Techcomfest</a>,{' '}
          <a href="https://league.gdgocipb.com/">Tech League</a>,{' '}
          <a href="https://hackathon.makassarkota.go.id/">Makassar Hackathon</a>, dan{' '}
          <a href="https://tri.sv.ugm.ac.id/category/lomba-seminar/">direktori lomba UGM</a>.
        </dd>
      </div>
      <div>
        <dt>Yang diperiksa worker</dt>
        <dd>
          Worker membaca feed dan halaman publik, mencocokkan judul atau ID dengan catatan resmi, lalu mengikuti tautan
          pendaftaran melalui domain dan path HTTPS yang diizinkan. Worker memeriksa status pendaftaran, tenggat, dan
          tanda bahaya seperti biaya rekrutmen. Halaman yang diblokir dan listing yang tidak bisa dipastikan dilewati.
        </dd>
      </div>
      <div>
        <dt>Aturan dan bukti</dt>
        <dd>
          Aturan dan pengecekan HTTP menentukan apakah sebuah listing dipublikasikan. Setiap listing menampilkan
          pengecekan yang lolos beserta waktunya. Pastikan ketersediaan dan syaratnya ke penyelenggara sebelum
          mendaftar.
        </dd>
      </div>
      <div>
        <dt>Cara AI dipakai</dt>
        <dd>
          Jika server punya kunci OpenRouter, model bahasa membaca halaman program resmi seperti{' '}
          <a href="https://www.chevening.org/scholarships/">Chevening</a> dan{' '}
          <a href="https://www.outreachy.org/apply/">Outreachy</a>, lalu menunjuk kalimat tenggat dan tautan
          pendaftaran. Pyxida hanya memublikasikannya jika kalimat itu muncul persis di halaman, tanggalnya terbaca
          sebagai hari yang sama, dan tautannya memang ditawarkan halaman itu. Model juga memastikan jenis pekerjaan
          yang tidak diberi label oleh perusahaan, lagi-lagi hanya dari kutipan persis, dan dengan model berbayar
          meninjau setiap listing untuk pemberitahuan penutupan atau permintaan biaya. Seminggu sekali model mencari
          sumber resmi baru di web; hanya situs di domain institusi terbatas yang di-crawl otomatis.{' '}
          <Link to="/assistant">Asisten</Link> hanya menjawab dari katalog saat ini.
        </dd>
      </div>
      <div>
        <dt>Jadwal pembaruan</dt>
        <dd>
          Worker mulai mengecek saat dijalankan, lalu menunggu {interval} setelah setiap putaran. Katalog menyembunyikan
          listing setelah tenggatnya lewat atau setelah 24 jam tanpa verifikasi yang berhasil.
        </dd>
      </div>
    </dl>
  )
}

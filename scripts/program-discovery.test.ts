import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allowedUrl } from '../src/server/http'
import type { Crawler } from '../src/server/http'
import { apnicWorkshopSource, incCompetitionSource, programSources } from '../src/server/programs'
import { verify } from '../src/server/verify'

function fixtureCrawler(pages: Record<string, string>): Crawler {
  return {
    async get(input, rules) {
      const url = allowedUrl(input, rules)
      const body = url && pages[url.href]
      assert.ok(url && body, `Unexpected request to ${input}`)
      return { url, body }
    },
  }
}

const indexComments = 'The organiser publishes applicant requirements, programme details, and the closing date here.'
const palantir = 'https://jobs.lever.co/palantir'
const firstPosting = `${palantir}/00000000-0000-0000-0000-000000000001`
const nextPosting = `${palantir}/00000000-0000-0000-0000-000000000002`
const fellowship = programSources.find(({ key }) => key.startsWith('palantir-american-tech-fellowship'))!

function fellowshipPages(listing: string, close: string, application = `${listing}/apply`) {
  return {
    [palantir]: `<a href="${listing}"><span>American Tech Fellowship</span><span>Remote — Scholarship</span></a>
      <a href="${listing}?source=homepage">American Tech Fellowship</a>
      <a href="https://jobs.lever.co/other/00000000-0000-0000-0000-000000000002">American Tech Fellowship</a>`,
    [listing]: `<main><h1>American Tech Fellowship</h1><p>${indexComments}
      Applications for the January cohort are open now through ${close}.</p>
      <a href="${application}">Apply</a></main>`,
    [application]: '<main><h1>American Tech Fellowship</h1><form></form></main>',
  }
}

test('discovers a new fellowship posting and deduplicates links to the same posting', async () => {
  const dates = [
    [firstPosting, 'December 11, 2026', '2026-12-07T00:00:00Z'],
    [nextPosting, 'December 15, 2027', '2027-12-07T00:00:00Z'],
  ]
  const ids = []
  for (const [listing, close, now] of dates) {
    const crawler = fixtureCrawler(fellowshipPages(listing, close))
    const candidates = await fellowship.discover(crawler)
    assert.equal(candidates.length, 1)
    const opportunity = await verify(candidates[0], crawler, new Date(now))
    assert.equal(opportunity.category, 'fellowship')
    assert.equal(opportunity.listingUrl, listing)
    ids.push(opportunity.id)
  }
  assert.equal(new Set(ids).size, 2)
})

test('rejects a fellowship application that belongs to a different posting', async () => {
  const crawler = fixtureCrawler(fellowshipPages(nextPosting, 'December 15, 2027', `${firstPosting}/apply`))
  const [candidate] = await fellowship.discover(crawler)
  await assert.rejects(verify(candidate, crawler, new Date('2027-12-07')), /application page did not match/)
})

test('discovers the next official workshop edition through the summit directory', async () => {
  const origin = 'https://2028.apricot.net'
  const listing = `${origin}/programme/apnicacademytraining`
  const fees = `${origin}/register/feeschedule`
  const terms = `${origin}/register/terms`
  const now = new Date('2027-12-07')
  const crawler = fixtureCrawler({
    'https://apricot.net/?lang=en': `<a href="${origin}/">APRICOT 2028</a>
      <a href="https://2029.apricot.net.example.org/">APRICOT 2029</a>`,
    [`${origin}/`]: `<main>The APRICOT 2028 Summit will be held in Bangkok.
      <a href="${fees}">Fee Schedule</a><a href="${listing}">APNIC Academy Training</a></main>`,
    [fees]: `<p>APNIC Academy Training registration closes on 12th February 2028</p>
      <a href="${listing}">APNIC Academy Training</a>`,
    [listing]: `<main><h1>APNIC Academy Training</h1><p>${indexComments}</p>
      <a href="${terms}">Terms &amp; Register</a></main>`,
    [terms]:
      '<main>Registration for APRICOT 2028 is now open. <a href="https://apnic.my.site.com/eventRegistration/s/?eventId=a0BOc000004n4hhMAA">Register Now</a></main>',
  })
  const [candidate] = await apnicWorkshopSource(() => now).discover(crawler)
  const result = await verify(candidate, crawler, now)
  assert.equal(result.category, 'workshop')
  assert.equal(result.location, 'Bangkok, Thailand')
  assert.equal(result.deadline, '2028-02-12T16:59:59.000Z')
  assert.equal(result.evidence.find(({ kind }) => kind === 'status')?.url, fees)
})

test('reads scholarship registration dates in Indonesian and waits for the published opening', async () => {
  const source = programSources.find(({ key }) => key === 'telkom-university-merit-scholarship')!
  const directory = 'https://smb.telkomuniversity.ac.id/'
  const listing = `${directory}jalur-seleksi/jalur-beasiswa-prestasi/`
  const portal = 'https://situ-adm.telkomuniversity.ac.id/admission/auth/signup'
  const crawler = fixtureCrawler({
    [directory]: `<a href="${listing}">Telkom University merit scholarship</a>`,
    [listing]: `<main><h1>Jalur Beasiswa Prestasi</h1><p>${indexComments}</p>
      <p>Pembukaan Pendaftaran</p><p>23 November 2027</p><p>Penutupan Pendaftaran</p><p>15 Januari 2028</p>
      <a href="${portal}">Daftar Sekarang</a></main>`,
    [portal]:
      '<html><head><title>Student Admission Tel-U</title><meta name="description" content="Aplikasi Penerimaan Mahasiswa Baru Telkom University" /></head><body><div id="root"></div></body></html>',
  })
  const [candidate] = await source.discover(crawler)
  await assert.rejects(verify(candidate, crawler, new Date('2027-11-20')), /registration has not opened/)
  const result = await verify(candidate, crawler, new Date('2027-12-01'))
  assert.equal(result.category, 'scholarship')
  assert.equal(result.region, 'indonesia')
  assert.equal(result.deadline, '2028-01-15T16:59:59.000Z')
})

test('follows the newly published research programme and checks the year on its application page', async () => {
  const source = programSources.find(({ key }) => key === 'cern-openlab')!
  const directory = 'https://careers.cern/programmes/summer-studentship/'
  const listing = 'https://careers.cern/jobs/cern-openlab-summer-student-programme-2028/'
  const application =
    'https://jobs.smartrecruiters.com/oneclick-ui/company/CERN/publication/00000000-0000-0000-0000-000000000001'
  const pages = {
    [directory]: `<a href="${listing}">CERN Openlab Summer Student Programme 2028</a>`,
    [listing]: `<main><h1>CERN Openlab Summer Student Programme 2028</h1><p>${indexComments}
      Apply Before 21/01/2028 at 23:59.</p><a href="${application}">Apply Now</a></main>`,
    [application]: '<main><h1>CERN Openlab Summer Student Programme 2027</h1></main>',
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  const now = new Date('2027-12-07')
  await assert.rejects(verify(candidate, crawler, now), /application page did not match/)
  pages[application] = '<main><h1>CERN Openlab Summer Student Programme 2028</h1></main>'
  const result = await verify(candidate, crawler, now)
  assert.equal(result.category, 'other')
  assert.equal(result.listingUrl, listing)
})

test('reads a scholarship application window that crosses into a new calendar year', async () => {
  const source = programSources.find(({ key }) => key === 'ums-postgraduate-scholarship')!
  const index = 'https://pmb.ums.ac.id/'
  const listing = `${index}program/magister/`
  const portal = 'https://ods.ums.ac.id/'
  const crawler = fixtureCrawler({
    [index]: `<a href="${listing}">Magister</a>`,
    [listing]: `<main><p>${indexComments}</p>
      <p>Pendaftaran &amp; Pengajuan Beasiswa Pascasarjana</p><p>2 Desember – 18 Januari 2028</p>
      <a href="${portal}">https://ods.ums.ac.id</a></main>`,
    [portal]: `<main><h1>Penerimaan Mahasiswa Baru UMS</h1><a href="${portal}pasca/daftar/">Program Magister</a></main>`,
  })
  const [candidate] = await source.discover(crawler)
  await assert.rejects(verify(candidate, crawler, new Date('2027-12-01T00:00:00Z')), /registration has not opened/)
  const result = await verify(candidate, crawler, new Date('2027-12-02T00:00:00Z'))
  assert.equal(result.deadline, '2028-01-18T16:59:59.000Z')
  assert.equal(result.applicationUrl, portal)
})

test('discovers the next Andalas research call and reads a compact registration range', async () => {
  const source = programSources.find(({ key }) => key === 'andalas-domestic-collaborative-research')!
  const index = 'https://lppm.unand.ac.id/pengumuman/'
  const listing =
    'https://lppm.unand.ac.id/penerimaan-proposal-riset-kolaborasi-dalam-negeri-rkdn-program-equity-tahun-2027-2028/'
  const portal = 'https://risetkolaborasi.its.ac.id/'
  const title = 'Penerimaan Proposal Riset Kolaborasi Dalam Negeri'
  const crawler = fixtureCrawler({
    [index]: `<a href="${listing}">${title} 2027/2028</a>
      <a href="https://lppm.unand.ac.id/hasil-seleksi-riset-kolaborasi-dalam-negeri-2027/">${title}</a>`,
    [listing]: `<main><h1>${title} 2027/2028</h1><p>${indexComments}</p>
      <p>Periode pengajuan: 1–22 Desember 2027</p><a href="${portal}">${portal}</a></main>`,
    [portal]: '<main><h1>Riset Kolaborasi Indonesia</h1><form><input type="password"></form></main>',
  })
  const candidates = await source.discover(crawler)
  assert.equal(candidates.length, 1)
  const [candidate] = candidates
  await assert.rejects(verify(candidate, crawler, new Date('2027-11-30T12:00:00Z')), /registration has not opened/)
  const result = await verify(candidate, crawler, new Date('2027-12-07'))
  assert.equal(result.category, 'other')
  assert.equal(result.region, 'indonesia')
  assert.equal(result.deadline, '2027-12-22T16:59:59.000Z')
})

test('checks the Hasanuddin call against the university portal and preserves the published WITA deadline', async () => {
  const source = programSources.find(({ key }) => key === 'hasanuddin-thematic-research-group')!
  const index = 'https://lp2m.unhas.ac.id/'
  const listing = `${index}pengumuman-penerimaan-proposal-thematic-research-group-trg-batch-9-tahun-2027/`
  const portal = 'https://pdlppm.unhas.ac.id/'
  const title = 'Penerimaan Proposal Thematic Research Group'
  const pages = {
    [index]: `<h1>Universitas Hasanuddin</h1><a href="${listing}">${title}</a>`,
    [listing]: `<main><h1>${title} Batch 9</h1><p>${indexComments}</p>
      <p>Penerimaan Proposal TRG Batch 9 dilaksanakan mulai tanggal 16 November s.d 10 Desember 2027</p>
      <p>Unggah melalui <a href="${portal}">${portal}</a> paling lambat tanggal 10 Desember 2027 Pukul 23.59 WITA.</p></main>`,
    [portal]: '<main><h1>SIM LPPM - UNHAS</h1><form><input type="password"></form></main>',
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  const result = await verify(candidate, crawler, new Date('2027-12-09'))
  assert.equal(result.deadline, '2027-12-10T15:59:00.000Z')
  await assert.rejects(verify(candidate, crawler, new Date(result.deadline!)), /deadline has passed/)
  pages[portal] = '<main><h1>Unrelated login</h1><form><input type="password"></form></main>'
  await assert.rejects(verify(candidate, crawler, new Date('2027-12-09')), /application page did not match/)
})

test('uses the Techcomfest registration deadline and rejects another edition’s form', async () => {
  const source = programSources.find(({ key }) => key === 'techcomfest-web-application')!
  const index = 'https://techcomfest.ukmpcc.org/'
  const listing = `${index}competition/web-application`
  const portal = `${index}register`
  const pages = {
    [index]: `<h1>TECHCOMFEST 2028</h1><a href="${listing}">Details</a>
      <p>Pendaftaran Gelombang 2: 24 November - 17 Desember 2027</p>`,
    [listing]: `<title>TECHCOMFEST 2028 - Web Application</title><main><h1>Web Application</h1>
      <p>${indexComments}</p><p>Gelombang Pertama Rp75.000 27 Oktober – 23 November 2027</p>
      <p>Gelombang Kedua Rp85.000 24 November – 17 Desember 2027</p>
      <p>Deadline 18 Desember 2027</p><a href="${portal}">Join the Challenge</a></main>`,
    [portal]: `<main><h1>Welcome to Techcomfest 2028</h1><p>Konfirmasi Password</p><form method="POST" action="${portal}"><input name="password"><input name="password_confirmation"></form></main>`,
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  const time = new Date('2027-12-07')
  const result = await verify(candidate, crawler, time)
  assert.equal(result.category, 'competition')
  assert.equal(result.field, 'software')
  assert.equal(result.deadline, '2027-12-17T16:59:59.000Z')
  pages[portal] = pages[portal].replace('2028', '2027')
  await assert.rejects(verify(candidate, crawler, time), /application page did not match/)
})

test('checks Tech League eligibility and distinguishes registration from submission', async () => {
  const source = programSources.find(({ key }) => key === 'tech-league-software-development')!
  const index = 'https://league.gdgocipb.com/'
  const listing = `${index}kategori/software-development`
  const portal = `${index}daftar`
  const pages = {
    [index]: `<main><h1>Tech League</h1><a href="${listing}">Software Development</a>
      <p>Pendaftaran tim dibuka sampai Senin, 4 Januari 2027, 23.59 WIB.</p>
      <p>Masuk dengan akun Google. Mulai Senin, 7 Desember 2026, 14.00 WIB, bentuk tim.</p></main>`,
    [listing]: `<main><h1>Software Development</h1><p>${indexComments}</p>
      <p>Peserta adalah mahasiswa aktif D3, D4, atau S1. Batas pengumpulan karya 6 Januari 2027.</p>
      <a href="${portal}">Daftar Sekarang</a></main>`,
    [portal]: '<title>Daftar Tech League · GDGoC IPB</title><main>Menghubungkan akunmu…</main>',
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  await assert.rejects(verify(candidate, crawler, new Date('2026-12-07T06:59:00Z')), /registration has not opened/)
  const result = await verify(candidate, crawler, new Date('2026-12-08'))
  assert.equal(result.category, 'competition')
  assert.equal(result.deadline, '2027-01-04T16:59:00.000Z')
  assert.equal(result.field, 'software')
  pages[listing] = pages[listing].replace('mahasiswa aktif D3, D4, atau S1', 'siswa SMA')
  await assert.rejects(
    verify(candidate, crawler, new Date('2026-12-08')),
    /programme title, deadline, or official link/,
  )
})

test('reads Makassar’s public schedule without executing JavaScript and checks the edition on its form', async () => {
  const source = programSources.find(({ key }) => key === 'makassar-hackathon')!
  const index = 'https://hackathon.makassarkota.go.id/'
  const script = `${index}assets/index-Hash2027.js`
  const portal = 'https://forms.makassarkota.go.id/forms/makassar-hackathon-2027'
  const pages = {
    [index]:
      '<title>Makassar Hackathon 2027</title><meta property="og:site_name" content="Makassar Hackathon 2027"><meta property="og:description" content="Pendaftaran lomba pengembangan prototipe untuk Kota Makassar."><script type="module" src="/assets/index-Hash2027.js"></script>',
    [script]: `registrationUrl:"${portal}",description:"Terbuka untuk mahasiswa aktif, fresh graduate, developer dan praktisi IT.",id:"open-registration",description:"Pendaftaran dibuka.",startMs:Date.parse("2027-12-04T00:00:00+08:00"),endMs:Date.parse("2027-12-15T17:00:00+08:00")`,
    [portal]: `<link rel="canonical" href="${portal}"><main><h1>Makassar Hackathon 2027</h1><form></form></main>`,
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  const now = new Date('2027-12-08')
  const result = await verify(candidate, crawler, now)
  assert.equal(result.category, 'competition')
  assert.equal(result.region, 'indonesia')
  assert.equal(new Date(result.deadline!).toISOString(), '2027-12-15T09:00:00.000Z')
  assert.equal(result.evidence.find(({ kind }) => kind === 'status')?.url, script)
  pages[portal] = pages[portal].replace('Makassar Hackathon 2027', 'Makassar Hackathon 2026')
  await assert.rejects(verify(candidate, crawler, now), /application page did not match/)
  pages[script] = pages[script].replace(portal, 'https://example.org/forms/makassar-hackathon-2027')
  await assert.rejects(source.discover(crawler), /official registration window, eligibility, or form did not match/)
})

test('discovers the next ICPC Indonesia season through its official index', async () => {
  const now = new Date('2027-09-08')
  const index = 'https://icpc-idn.github.io/web-icpc/2028/'
  const listing = `${index}provincial/inc/`
  const registration = `${listing}registration/`
  const crawler = fixtureCrawler({
    'https://icpc-idn.github.io/web-icpc/2027/': '<h1>ICPC Indonesia 2027</h1>',
    [index]: `<h1>ICPC Indonesia 2028</h1><a href="${listing}">INC</a>`,
    [listing]: `<main><h1>Indonesia National Contest (INC) 2028</h1><p>${indexComments}</p>
      <p>Eligibility Rules. Registration: 28 August 2028 to 14 October 2028</p>
      <a href="${registration}">Registration Flow</a></main>`,
    [registration]:
      '<main><h1>INC Registration</h1><a href="https://icpc.global/private/teamRegistration">Register</a></main>',
  })
  const [candidate] = await incCompetitionSource(() => now).discover(crawler)
  const result = await verify(candidate, crawler, new Date('2028-09-01'))
  assert.equal(result.category, 'competition')
  assert.equal(result.subtype, 'Competitive programming')
  assert.equal(result.deadline, '2028-10-14T16:59:59.000Z')
})

test('requires the UGM networking track to accept university students or the public', async () => {
  const source = programSources.find(({ key }) => key === 'ugm-national-networking-competition')!
  const index = 'https://tri.sv.ugm.ac.id/category/lomba-seminar/'
  const listing = 'https://tri.sv.ugm.ac.id/national-networking-competition-5-0/'
  const form = 'https://docs.google.com/forms/d/e/example/viewform'
  const pages = {
    [index]: `<h1>Universitas Gadjah Mada</h1><a href="${listing}">National Networking Competition 5.0</a>`,
    [listing]: `<main><h1>National Networking Competition 5.0</h1><p>${indexComments}</p>
      <p>Networking track terbuka untuk mahasiswa. Batas pendaftaran: 15 Desember 2027.</p>
      <a href="${form}">Formulir Pendaftaran</a></main>`,
    [form]: '<main><h1>NETCOMP 5.0</h1><form></form></main>',
  }
  const crawler = fixtureCrawler(pages)
  const [candidate] = await source.discover(crawler)
  const now = new Date('2027-12-08')
  const result = await verify(candidate, crawler, now)
  assert.equal(result.category, 'competition')
  assert.equal(result.field, 'networking')
  pages[listing] = pages[listing].replace(
    'Networking track terbuka untuk mahasiswa',
    'Networking track hanya untuk siswa SMA',
  )
  await assert.rejects(verify(candidate, crawler, now), /programme title, deadline, or official link/)
})

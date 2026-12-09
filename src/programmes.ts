export type Opening = { round: string; opened: string | null; closed: string; source: string }
export type UsualOpening = { round: string; month: number; day: number }

export type SeasonalProgramme = {
  slug: string
  name: string
  organizer: string
  summary: string
  officialUrl: string
  /** Phrase that finds the programme's own listing in the catalogue while a round is open. */
  query: string
  pattern: string
  /** The earliest day each round has opened in past years, or null when rounds have no fixed season. */
  usual: UsualOpening[] | null
  openings: Opening[]
}

export const seasonalProgrammes: SeasonalProgramme[] = [
  {
    slug: 'lpdp',
    name: 'LPDP scholarship',
    organizer: 'Lembaga Pengelola Dana Pendidikan, Ministry of Finance',
    summary: "Fully funded master's and doctoral scholarships in Indonesia and abroad.",
    officialUrl: 'https://lpdp.kemenkeu.go.id/',
    query: '"LPDP"',
    pattern: 'Two rounds a year: Batch 1 has opened in mid or late January, Batch 2 at the end of June.',
    usual: [
      { round: 'Batch 1', month: 1, day: 17 },
      { round: 'Batch 2', month: 6, day: 30 },
    ],
    openings: [
      {
        round: 'Batch 1 2025',
        opened: '2025-01-17',
        closed: '2025-02-17',
        source:
          'https://news.detik.com/berita/d-7744187/beasiswa-lpdp-2025-tahap-1-jadwal-syarat-hingga-cara-pendaftaran',
      },
      {
        round: 'Batch 2 2025',
        opened: '2025-06-30',
        closed: '2025-07-31',
        source: 'https://news.detik.com/berita/d-7993835/pendaftaran-beasiswa-lpdp-2025-tahap-2-jadwal-hingga-syarat',
      },
      {
        round: 'Batch 1 2026',
        opened: '2026-01-22',
        closed: '2026-02-23',
        source: 'https://www.idntimes.com/life/education/jadwal-lpdp-2026-terbaru-00-r2rw5-pdzcly',
      },
    ],
  },
  {
    slug: 'beasiswa-indonesia-bangkit',
    name: 'Beasiswa Indonesia Bangkit',
    organizer: 'Ministry of Religious Affairs with LPDP',
    summary: "Bachelor's, master's and doctoral scholarships at Indonesian and overseas universities.",
    officialUrl: 'https://beasiswa.kemenag.go.id/',
    query: '"Indonesia Bangkit"',
    pattern: 'Once a year, opening on 1 April.',
    usual: [{ round: 'Registration', month: 4, day: 1 }],
    openings: [
      {
        round: '2025',
        opened: '2025-04-01',
        closed: '2025-05-31',
        source:
          'https://www.detik.com/edu/beasiswa/d-7838004/pendaftaran-beasiswa-indonesia-bangkit-2025-jadwal-syarat-cara-daftar',
      },
      {
        round: '2026',
        opened: '2026-04-01',
        closed: '2026-06-05',
        source:
          'https://www.detik.com/edu/beasiswa/d-8512118/pendaftaran-beasiswa-indonesia-bangkit-diperpanjang-sampai-5-juni-2026',
      },
    ],
  },
  {
    slug: 'beasiswa-unggulan',
    name: 'Beasiswa Unggulan',
    organizer: 'Ministry of Primary and Secondary Education',
    summary:
      "Bachelor's, master's and doctoral scholarships for high achievers at Indonesian and overseas universities.",
    officialUrl: 'https://beasiswaunggulan.kemendikdasmen.go.id/',
    query: '"Beasiswa Unggulan"',
    pattern:
      'Once a year, with a short window: mid-July in 2025 and late August in 2026. The reminder uses the earlier date.',
    usual: [{ round: 'Registration', month: 7, day: 14 }],
    openings: [
      {
        round: '2025',
        opened: '2025-07-14',
        closed: '2025-07-27',
        source:
          'https://www.kompas.tv/info-publik/604533/pendaftaran-beasiswa-unggulan-2025-dibuka-14-juli-simak-syarat-dan-jadwal-lengkapnya',
      },
      {
        round: '2026',
        opened: '2026-08-20',
        closed: '2026-08-24',
        source:
          'https://katadata.co.id/lifestyle/varia/6a86aa1c38213/pendaftaran-beasiswa-unggulan-2026-simak-jadwal-dan-syaratnya',
      },
    ],
  },
  {
    slug: 'australia-awards',
    name: 'Australia Awards Scholarships',
    organizer: 'Australian Government, Department of Foreign Affairs and Trade',
    summary: "Fully funded master's and doctoral study at Australian universities.",
    officialUrl: 'https://www.australiaawardsindonesia.org/',
    query: '"Australia Awards"',
    pattern: 'Once a year, opening on 1 February and closing at the end of April, for study starting the next year.',
    usual: [{ round: 'Applications', month: 2, day: 1 }],
    openings: [
      {
        round: '2027 intake',
        opened: '2026-02-01',
        closed: '2026-04-30',
        source:
          'https://www.studyaustralia.gov.au/en/tools-and-resources/news/australia-awards-scholarships-applications-2027',
      },
    ],
  },
  {
    slug: 'chevening',
    name: 'Chevening Scholarships',
    organizer: 'UK Foreign, Commonwealth and Development Office',
    summary: "Fully funded one-year master's degrees in the United Kingdom.",
    officialUrl: 'https://www.chevening.org/scholarship/indonesia/',
    query: '"Chevening"',
    pattern: 'Once a year, opening in early August and closing in early October.',
    usual: [{ round: 'Applications', month: 8, day: 4 }],
    openings: [
      {
        round: '2026/27',
        opened: '2025-08-05',
        closed: '2025-10-07',
        source:
          'https://www.metrotvnews.com/read/b7WCgBD8-pendaftaran-beasiswa-chevening-2025-resmi-dibuka-ini-syarat-dan-jadwal-lengkapnya',
      },
      {
        round: '2027/28',
        opened: '2026-08-04',
        closed: '2026-10-06',
        source:
          'https://www.gov.uk/government/news/applications-open-for-2027-to-2028-chevening-scholarships-to-study-in-the-uk',
      },
    ],
  },
  {
    slug: 'rekrutmen-bersama-bumn',
    name: 'Rekrutmen Bersama BUMN',
    organizer: 'Forum Human Capital Indonesia and the Ministry of State-Owned Enterprises',
    summary: 'Joint recruitment for graduate and experienced roles across state-owned enterprises.',
    officialUrl: 'https://rekrutmenbersama.fhcibumn.id/',
    query: '"Rekrutmen Bersama BUMN"',
    pattern:
      'Not held every year. The last confirmed round opened in early March 2025, so the reminder is an estimate.',
    usual: [{ round: 'Registration', month: 3, day: 7 }],
    openings: [
      {
        round: '2025',
        opened: '2025-03-07',
        closed: '2025-03-19',
        source:
          'https://www.kompas.com/tren/read/2025/03/17/141500265/pendaftaran-rekrutmen-bersama-bumn-2025-diperpanjang-cek-lowongan-yang',
      },
    ],
  },
  {
    slug: 'maganghub',
    name: 'MagangHub',
    organizer: 'Ministry of Manpower',
    summary: 'Paid six-month internships for recent graduates at companies and government agencies.',
    officialUrl: 'https://maganghub.kemnaker.go.id/',
    query: '"MagangHub"',
    pattern: 'Batches open several times a year at short notice, so there is no date to set a reminder for.',
    usual: null,
    openings: [
      {
        round: 'Cohort II, batch 1',
        opened: null,
        closed: '2026-07-28',
        source:
          'https://kemnaker.go.id/news/detail/pendaftaran-maganghub-angkatan-ii-batch-1-masih-dibuka-hingga-28-juli-2026',
      },
      {
        round: 'Cohort II, batch 3B',
        opened: '2026-11-23',
        closed: '2026-12-01',
        source:
          'https://www.jawapos.com/ekonomi/2611240354/kemnaker-buka-pendaftaran-maganghub-batch-3b-hingga-1-desember-2026',
      },
    ],
  },
]

const jakartaDay = (now: Date) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)

/** The next calendar day each round is expected to open, judged from Jakarta's date. */
export function nextOpenings(programme: SeasonalProgramme, now = new Date()) {
  const today = jakartaDay(now)
  const year = Number(today.slice(0, 4))
  return (programme.usual ?? [])
    .map(({ round, month, day }) => {
      const date = (offset: number) =>
        `${year + offset}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      return { round, date: date(0) >= today ? date(0) : date(1) }
    })
    .sort((left, right) => left.date.localeCompare(right.date))
}

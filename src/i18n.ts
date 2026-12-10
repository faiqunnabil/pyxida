import { useRouterState } from '@tanstack/react-router'
import { basePath } from './site'

export type Locale = 'en' | 'id'

const prefix = /^\/id(?=[/?#]|$)/

/** The locale a public URL asks for: Indonesian under /id/, English everywhere else. */
export function localeOf(href: string): Locale {
  const path = basePath && href.startsWith(basePath) ? href.slice(basePath.length) : href
  return prefix.test(path) ? 'id' : 'en'
}

/**
 * Router rewrite that serves the same routes under /id/. Links keep the locale of the page they are built on,
 * read from its public URL, because the router may parse that URL before it knows the base path.
 */
export function localeRewrite(currentHref: () => string) {
  return {
    input: ({ url }: { url: URL }) => {
      if (prefix.test(url.pathname)) url.pathname = url.pathname.slice(3) || '/'
      return url
    },
    output: ({ url }: { url: URL }) => {
      if (localeOf(currentHref()) === 'id') url.pathname = url.pathname === '/' ? '/id' : `/id${url.pathname}`
      return url
    },
  }
}

const indonesian: Record<string, string> = {
  'Pyxida | Verified Opportunities': 'Pyxida | Peluang Terverifikasi',
  'Verified jobs, conferences, student exchanges, scholarships, fellowships, workshops, and competitions in Indonesia and abroad.':
    'Lowongan kerja, konferensi, pertukaran pelajar, beasiswa, fellowship, workshop, dan kompetisi terverifikasi di Indonesia dan luar negeri.',
  'Pyxida new listings': 'Listing baru Pyxida',
  'Loading the catalogue…': 'Memuat katalog…',
  'This page could not load': 'Halaman ini gagal dimuat',
  'Try reloading the page.': 'Coba muat ulang halaman.',
  'Back to the catalogue': 'Kembali ke katalog',
  'Page not found': 'Halaman tidak ditemukan',
  'Check the address or browse the current listings.': 'Periksa alamatnya atau jelajahi listing yang tersedia.',
  'Skip to content': 'Langsung ke konten',
  'Pyxida home': 'Beranda Pyxida',
  'Opportunity categories': 'Kategori peluang',
  All: 'Semua',
  'All opportunities': 'Semua peluang',
  'Ask Pyxida': 'Tanya Pyxida',
  Upcoming: 'Segera dibuka',
  'Upcoming programmes': 'Program mendatang',
  'Sources and verification': 'Sumber dan verifikasi',
  Saved: 'Tersimpan',
  'Saved listings': 'Listing tersimpan',
  Browse: 'Jelajahi',
  'Verification method': 'Metode verifikasi',
  'Dark mode': 'Mode gelap',
  Save: 'Simpan',

  Internships: 'Magang',
  'Full-time Jobs': 'Kerja Penuh Waktu',
  'Contract Jobs': 'Kerja Kontrak',
  Conferences: 'Konferensi',
  'Student Exchanges': 'Pertukaran Pelajar',
  Scholarships: 'Beasiswa',
  Fellowships: 'Fellowship',
  Workshops: 'Workshop',
  Competitions: 'Kompetisi',
  'Other Opportunities': 'Peluang Lainnya',
  'Featured employers': 'Perusahaan unggulan',
  'Featured organizers': 'Penyelenggara unggulan',
  'Featured universities': 'Universitas unggulan',
  'Featured scholarship providers': 'Penyedia beasiswa unggulan',
  'Featured fellowship providers': 'Penyedia fellowship unggulan',
  'Featured workshop organizers': 'Penyelenggara workshop unggulan',
  'Find internships in technology and 2D art from employers in Indonesia and abroad.':
    'Temukan magang di bidang teknologi dan seni 2D dari perusahaan di Indonesia dan luar negeri.',
  'Browse full-time roles in technology and 2D art, including on-site, remote, and hybrid positions.':
    'Jelajahi lowongan penuh waktu di bidang teknologi dan seni 2D, termasuk posisi di lokasi, remote, dan hybrid.',
  'Find fixed-term and freelance roles that employers list as contract work.':
    'Temukan posisi berjangka dan freelance yang dicantumkan perusahaan sebagai kerja kontrak.',
  'Find technology conferences, attendee registration, and calls for papers or presentations.':
    'Temukan konferensi teknologi, pendaftaran peserta, serta call for papers atau presentasi.',
  'Find student exchanges in Indonesia and abroad, with links to eligibility and application details.':
    'Temukan program pertukaran pelajar di Indonesia dan luar negeri, lengkap dengan tautan syarat dan cara mendaftar.',
  'Find funding for study and check eligibility and deadlines on the provider’s website.':
    'Temukan pendanaan studi, lalu cek syarat dan tenggatnya di situs penyedia.',
  'Find fellowships for research, practical projects, or professional development.':
    'Temukan fellowship untuk riset, proyek praktis, atau pengembangan profesional.',
  'Find hands-on training, short courses, and workshops with registration details.':
    'Temukan pelatihan praktik, kursus singkat, dan workshop beserta info pendaftarannya.',
  'Find programming contests, hackathons, and networking competitions in Indonesia and abroad.':
    'Temukan lomba pemrograman, hackathon, dan kompetisi jaringan di Indonesia dan luar negeri.',
  'Find research calls, student programs, and other opportunities with an application process.':
    'Temukan panggilan riset, program mahasiswa, dan peluang lain yang punya proses pendaftaran.',

  'Software Engineering': 'Rekayasa Perangkat Lunak',
  'Mobile Development': 'Pengembangan Mobile',
  'Cloud & Infrastructure': 'Cloud & Infrastruktur',
  Networking: 'Jaringan',
  'UI/UX Design': 'Desain UI/UX',
  'Product & Project Management': 'Manajemen Produk & Proyek',
  '2D Art': 'Seni 2D',
  'On-site': 'Di lokasi',
  International: 'Internasional',
  'Closing within 7 days': 'Tutup dalam 7 hari',
  'Closing within 30 days': 'Tutup dalam 30 hari',
  'Reviewed source or directory': 'Sumber atau direktori yang ditinjau',
  'Matching official listing': 'Listing resmi yang cocok',
  'Official application page responded': 'Halaman pendaftaran resmi merespons',
  'Deadline was open at the time of the check': 'Tenggat masih terbuka saat pengecekan',
  'Published on the active recruitment board': 'Dipublikasikan di papan rekrutmen yang aktif',

  'Full-time': 'Penuh waktu',
  Internship: 'Magang',
  Contract: 'Kontrak',
  Conference: 'Konferensi',
  Exchange: 'Pertukaran pelajar',
  Scholarship: 'Beasiswa',
  Competition: 'Kompetisi',
  Programme: 'Program',
  'Attendee registration': 'Pendaftaran peserta',
  'Call for presentations': 'Call for presentations',
  'Competitive programming': 'Pemrograman kompetitif',
  'IT competition': 'Kompetisi IT',
  'Master’s scholarship': 'Beasiswa magister',
  'Networking competition': 'Kompetisi jaringan',
  'Paid workshop': 'Workshop berbayar',
  'Postgraduate scholarship': 'Beasiswa pascasarjana',
  'Research funding': 'Pendanaan riset',
  'Research programme': 'Program riset',
  'Student exchange': 'Pertukaran pelajar',
  'Technology fellowship': 'Fellowship teknologi',
  'Undergraduate scholarship': 'Beasiswa sarjana',
  'University nomination': 'Nominasi universitas',

  Deadline: 'Tenggat',
  'No deadline listed': 'Tanpa tenggat',
  'Closes today': 'Tutup hari ini',
  New: 'Baru',
  'Featured opportunities': 'Peluang unggulan',
  'Verified tech jobs, events, and study programs in Indonesia and abroad.':
    'Lowongan teknologi, acara, dan program studi terverifikasi di Indonesia dan luar negeri.',
  'Last checked': 'Terakhir dicek',
  'Jakarta time': 'WIB',
  'Verification status': 'Status verifikasi',
  'Sources and checks': 'Sumber dan pengecekan',
  'Follow this search': 'Ikuti pencarian ini',
  Follow: 'Ikuti',
  'new listings': 'listing baru',
  'RSS feed': 'Feed RSS',
  'Deadline calendar (.ics)': 'Kalender tenggat (.ics)',
  Listings: 'Listing',
  'Search opportunities': 'Cari peluang',
  'Title, organization, or location': 'Judul, organisasi, atau lokasi',
  'Clear search': 'Hapus pencarian',
  Location: 'Lokasi',
  'All locations': 'Semua lokasi',
  'Filter by field': 'Filter menurut bidang',
  'All fields': 'Semua bidang',
  'Filter by deadline': 'Filter menurut tenggat',
  'Any deadline': 'Tenggat apa saja',
  'Sort listings': 'Urutkan listing',
  'Best match': 'Paling relevan',
  'Recently checked': 'Baru dicek',
  'Earliest deadline': 'Tenggat terdekat',
  'Newest first': 'Terbaru',
  'Work arrangements': 'Sistem kerja',
  'Any arrangement': 'Semua sistem kerja',
  'Any experience': 'Semua pengalaman',
  'Reset filters': 'Reset filter',
  'Built and maintained by': 'Dibangun dan dikelola oleh',
  'Remote, open to Indonesia': 'Remote, terbuka untuk Indonesia',
  'Check each role for country or time zone restrictions.':
    'Periksa batasan negara atau zona waktu di setiap lowongan.',
  'Remote roles whose listing hires worldwide or in Asia and sets no residency or work permit rule.':
    'Lowongan remote yang merekrut dari seluruh dunia atau Asia tanpa syarat domisili atau izin kerja.',
  Experience: 'Pengalaman',
  'Fresh graduate friendly': 'Ramah fresh graduate',
  'Junior, associate, and graduate titles, or listings that welcome fresh graduates or ask for under two years of experience.':
    'Posisi junior, associate, dan graduate, atau lowongan yang menerima fresh graduate atau meminta pengalaman kurang dari dua tahun.',
  'Featured listings': 'Listing unggulan',
  'Show more listings': 'Tampilkan lebih banyak',
  'The catalogue is unavailable': 'Katalog sedang tidak tersedia',
  'No matching listings': 'Tidak ada listing yang cocok',
  'No verified listings yet': 'Belum ada listing terverifikasi',
  'Try a different search or clear one of the filters.': 'Coba kata kunci lain atau hapus salah satu filter.',
  'Listings appear once the source and application page pass verification.':
    'Listing muncul setelah sumber dan halaman pendaftarannya lolos verifikasi.',
  'Reload catalogue': 'Muat ulang katalog',
  'Clear search and filters': 'Hapus pencarian dan filter',

  'Work arrangement': 'Sistem kerja',
  'not specified by the employer': 'tidak disebutkan oleh pemberi kerja',
  'Open application page': 'Buka halaman pendaftaran',
  'in a new tab': 'di tab baru',
  'View official listing': 'Lihat listing resmi',
  'Add deadline to calendar': 'Tambahkan tenggat ke kalender',
  'Verification evidence': 'Bukti verifikasi',
  Checked: 'Dicek',
  'AI review': 'Tinjauan AI',
  'read the listing on': 'membaca listing ini pada',
  'Read the verification method': 'Baca metode verifikasi',
  'Report a problem with this listing': 'Laporkan masalah pada listing ini',
  'Similar opportunities': 'Peluang serupa',
  Organization: 'Organisasi',

  'Saved in this browser': 'Tersimpan di browser ini',
  'Loading saved listings…': 'Memuat listing tersimpan…',
  'Add saved deadlines to calendar': 'Tambahkan tenggat tersimpan ke kalender',
  'Nothing saved yet. Use the bookmark button on any listing to keep it here.':
    'Belum ada yang disimpan. Gunakan tombol bookmark di listing mana pun untuk menyimpannya di sini.',
  'Browse opportunities': 'Jelajahi peluang',

  'Seasonal programmes': 'Program musiman',
  'These national programmes open once or twice a year. The expected dates are estimates from past rounds, so always confirm on the official site.':
    'Program nasional ini dibuka sekali atau dua kali setahun. Perkiraan tanggalnya diambil dari periode sebelumnya, jadi selalu pastikan di situs resminya.',
  'Subscribe to every reminder': 'Langganan semua pengingat',
  'Registration is open now:': 'Pendaftaran sedang dibuka:',
  'Expected next:': 'Perkiraan berikutnya:',
  around: 'sekitar',
  'Past rounds': 'Periode sebelumnya',
  to: 'sampai',
  until: 'hingga',
  source: 'sumber',
  'Official site': 'Situs resmi',
  'Remind me': 'Ingatkan saya',
  'When LPDP, Beasiswa Indonesia Bangkit, Rekrutmen Bersama BUMN and MagangHub usually open, with reminders.':
    'Kapan LPDP, Beasiswa Indonesia Bangkit, Rekrutmen Bersama BUMN, dan MagangHub biasanya dibuka, lengkap dengan pengingat.',
  'LPDP scholarship': 'Beasiswa LPDP',
  'Lembaga Pengelola Dana Pendidikan, Ministry of Finance': 'Lembaga Pengelola Dana Pendidikan, Kementerian Keuangan',
  'Ministry of Religious Affairs with LPDP': 'Kementerian Agama bersama LPDP',
  'Ministry of Primary and Secondary Education': 'Kementerian Pendidikan Dasar dan Menengah',
  'Australian Government, Department of Foreign Affairs and Trade':
    'Pemerintah Australia, Department of Foreign Affairs and Trade',
  'UK Foreign, Commonwealth and Development Office': 'Foreign, Commonwealth and Development Office Inggris',
  'Forum Human Capital Indonesia and the Ministry of State-Owned Enterprises':
    'Forum Human Capital Indonesia dan Kementerian BUMN',
  'Ministry of Manpower': 'Kementerian Ketenagakerjaan',
  "Fully funded master's and doctoral scholarships in Indonesia and abroad.":
    'Beasiswa penuh S2 dan S3 di Indonesia dan luar negeri.',
  "Bachelor's, master's and doctoral scholarships at Indonesian and overseas universities.":
    'Beasiswa S1, S2, dan S3 di universitas dalam dan luar negeri.',
  "Bachelor's, master's and doctoral scholarships for high achievers at Indonesian and overseas universities.":
    'Beasiswa S1, S2, dan S3 bagi yang berprestasi di universitas dalam dan luar negeri.',
  "Fully funded master's and doctoral study at Australian universities.":
    'Beasiswa penuh S2 dan S3 di universitas Australia.',
  "Fully funded one-year master's degrees in the United Kingdom.": 'Beasiswa penuh S2 satu tahun di Inggris.',
  'Joint recruitment for graduate and experienced roles across state-owned enterprises.':
    'Rekrutmen bersama untuk lulusan baru dan berpengalaman di berbagai BUMN.',
  'Paid six-month internships for recent graduates at companies and government agencies.':
    'Magang berbayar enam bulan bagi lulusan baru di perusahaan dan instansi pemerintah.',
  'Two rounds a year: Batch 1 has opened in mid or late January, Batch 2 at the end of June.':
    'Dua tahap setahun: Tahap 1 dibuka pertengahan atau akhir Januari, Tahap 2 di akhir Juni.',
  'Once a year, opening on 1 April.': 'Sekali setahun, dibuka 1 April.',
  'Once a year, with a short window: mid-July in 2025 and late August in 2026. The reminder uses the earlier date.':
    'Sekali setahun dengan periode singkat: pertengahan Juli pada 2025 dan akhir Agustus pada 2026. Pengingat memakai tanggal yang lebih awal.',
  'Once a year, opening on 1 February and closing at the end of April, for study starting the next year.':
    'Sekali setahun, dibuka 1 Februari dan ditutup akhir April, untuk studi yang dimulai tahun berikutnya.',
  'Once a year, opening in early August and closing in early October.':
    'Sekali setahun, dibuka awal Agustus dan ditutup awal Oktober.',
  'Not held every year. The last confirmed round opened in early March 2025, so the reminder is an estimate.':
    'Tidak diadakan setiap tahun. Periode terakhir yang terkonfirmasi dibuka awal Maret 2025, jadi pengingatnya hanya perkiraan.',
  'Batches open several times a year at short notice, so there is no date to set a reminder for.':
    'Batch dibuka beberapa kali setahun secara mendadak, jadi tidak ada tanggal untuk pengingat.',
  'Batch 1': 'Tahap 1',
  'Batch 2': 'Tahap 2',
  'Batch 1 2025': 'Tahap 1 2025',
  'Batch 2 2025': 'Tahap 2 2025',
  'Batch 1 2026': 'Tahap 1 2026',
  Registration: 'Pendaftaran',
  Applications: 'Pendaftaran',
  '2027 intake': 'Angkatan 2027',
  'Cohort II, batch 1': 'Angkatan II, batch 1',
  'Cohort II, batch 3B': 'Angkatan II, batch 3B',

  Catalogue: 'Katalog',
  'Latest recorded crawl': 'Crawl terakhir yang tercatat',
  'Sources checked': 'Sumber dicek',
  'Sources reached': 'Sumber terjangkau',
  'Candidates found': 'Kandidat ditemukan',
  'Passed verification': 'Lolos verifikasi',
  'Crawl duration': 'Durasi crawl',
  min: 'menit',
  'Slowest sources in this crawl': 'Sumber paling lambat di crawl ini',
  'no open listings found': 'tidak ada listing terbuka',

  'Ask about the opportunities in the current catalogue. Answers come only from verified listings and link to each one. Check eligibility with the organizer before you apply.':
    'Tanyakan peluang yang ada di katalog saat ini. Jawaban hanya berasal dari listing terverifikasi dan menautkan setiap listing. Pastikan syaratnya ke penyelenggara sebelum mendaftar.',
  'Try one of these:': 'Coba salah satu:',
  You: 'Kamu',
  'Searching the catalogue…': 'Mencari di katalog…',
  'Your question': 'Pertanyaanmu',
  'Ask about internships, scholarships, competitions…': 'Tanya soal magang, beasiswa, kompetisi…',
  Send: 'Kirim',
  'The assistant could not answer. Try again in a moment.': 'Asisten tidak bisa menjawab. Coba lagi sebentar lagi.',
  'The assistant has reached its daily limit. Try again tomorrow.':
    'Asisten sudah mencapai batas hariannya. Coba lagi besok.',
  'The assistant is busy. Try again in a few minutes.': 'Asisten sedang sibuk. Coba lagi beberapa menit lagi.',
  'The assistant could not reach the language model. Try again later.':
    'Asisten tidak bisa menghubungi model bahasa. Coba lagi nanti.',
  'The assistant is not configured on this server.': 'Asisten belum diaktifkan di server ini.',
}

/** English text in the given locale; text without a translation stays English. */
export const translate = (locale: Locale, text: string) => (locale === 'id' ? (indonesian[text] ?? text) : text)

export const useLocale = () => useRouterState({ select: (state) => localeOf(state.location.publicHref) })

export function useT() {
  const locale = useLocale()
  return (text: string) => translate(locale, text)
}

/** Picks the English or Indonesian form of a sentence that a dictionary entry cannot hold. */
export const pick = (locale: Locale, english: string, indonesian: string) => (locale === 'id' ? indonesian : english)

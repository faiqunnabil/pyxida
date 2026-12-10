from boards import (
    canonical_board,
    extract_boards,
    extract_listings,
    guessed_boards,
    kalibrr_companies,
    kalibrr_search_url,
    same_company,
    slug_list,
    summarise,
    teamtailor_feed,
    workable_companies,
    workable_search_url,
    workable_slugs,
)


def test_extracts_boards_and_names_from_markdown_and_html():
    text = """
    - [Acme Robotics](https://jobs.lever.co/acme-robotics) | Remote
    <a href="https://job-boards.greenhouse.io/Widgets/jobs/123?utm_source=Simplify"><img alt="Apply"></a>
    https://boards.greenhouse.io/embed/job_board?for=gadgets
    https://jobs.ashbyhq.com/Linear%20App/abc https://jobs.ashbyhq.com/api/x https://jobs.lever.co/bad.slug/1
    """
    assert extract_boards(text) == {
        ("lever", "acme-robotics"): "Acme Robotics",
        ("greenhouse", "widgets"): "",
        ("greenhouse", "gadgets"): "",
        ("lever", "bad"): "",
    }


def test_extracts_workable_recruitee_and_teamtailor_boards():
    text = """
    https://apply.workable.com/thorlabs/j/2E65C95B04/apply https://apply.workable.com/j/2E65C95B04
    https://huaweicanada.recruitee.com/o/intern-engineer-ai https://wiser.teamtailor.com/jobs/1-pm
    https://owlco.na.teamtailor.com/jobs/2 https://www.recruitee.com/pricing
    """
    assert extract_boards(text) == {
        ("workable", "thorlabs"): "",
        ("recruitee", "huaweicanada"): "",
        ("teamtailor", "wiser"): "",
    }


def test_listings_keep_the_posting_company():
    rows = [
        {"company_name": "Acme", "url": "https://jobs.ashbyhq.com/acme/1"},
        {"company_name": "Other", "url": "https://acme.wd1.myworkdayjobs.com/x"},
    ]
    assert extract_listings(rows) == {("ashby", "acme"): "Acme"}


def test_greenhouse_board_needs_a_supported_role_on_its_own_pages():
    hosted = {
        "title": "Backend Engineer",
        "absolute_url": "https://job-boards.greenhouse.io/xendit/jobs/1",
        "location": {"name": "Jakarta"},
        "company_name": "Xendit",
    }
    elsewhere = {**hosted, "absolute_url": "https://careers.example.com/jobs/1"}
    sales = {**hosted, "title": "Account Executive"}
    assert summarise("greenhouse", "xendit", "", {"jobs": [hosted]}) == {
        "ats": "greenhouse",
        "board": "xendit",
        "company": "Xendit",
        "indonesia": True,
    }
    assert summarise("greenhouse", "xendit", "", {"jobs": [elsewhere, sales]}) is None


def test_lever_and_ashby_use_the_ats_spelling_of_the_board():
    lever = [
        {
            "text": "Site Reliability Engineer",
            "hostedUrl": "https://jobs.lever.co/NinjaVan/1",
            "categories": {"location": "Singapore", "allLocations": ["Singapore", "Indonesia"]},
        }
    ]
    assert canonical_board("lever", "ninjavan", lever) == "NinjaVan"
    assert summarise("lever", "ninjavan", "Ninja Van", lever) == {
        "ats": "lever",
        "board": "NinjaVan",
        "company": "Ninja Van",
        "indonesia": True,
    }
    ashby = {
        "jobs": [{"title": "Frontend Developer", "jobUrl": "https://jobs.ashbyhq.com/acme-co/1", "location": "Remote"}]
    }
    assert summarise("ashby", "acme-co", "", ashby)["company"] == "Acme Co"
    unlisted = {"jobs": [{**ashby["jobs"][0], "isListed": False}]}
    assert summarise("ashby", "acme-co", "", unlisted) is None


def test_kalibrr_companies_need_an_open_public_indonesian_tech_role():
    def row(**changes):
        base = {
            "name": "Backend Developer",
            "company": {"code": "pt-maju", "name": "PT Maju"},
            "visibility": "public",
            "apply_redirect_url": None,
            "application_end_date": "2027-01-31T00:00:00Z",
            "google_location": {"address_components": {"country": "Indonesia", "city": "Jakarta"}},
        }
        return {**base, **changes}

    payload = {
        "jobs": [
            row(),
            row(name="Sales Officer", company={"code": "pt-jual", "name": "PT Jual"}),
            row(company={"code": "pt-luar", "name": "PT Luar"}, apply_redirect_url="https://example.com"),
            row(
                company={"code": "pt-sg", "name": "SG"},
                google_location={"address_components": {"country": "Singapore"}},
            ),
        ]
    }
    assert kalibrr_companies(payload) == {"pt-maju": "PT Maju"}
    assert kalibrr_search_url("magang it", 200).endswith("offset=200&text=magang+it")


def test_workable_recruitee_and_teamtailor_boards_need_a_supported_role_on_their_own_pages():
    workable = {
        "name": "AYANA Hospitality",
        "jobs": [
            {
                "title": "IT Developer",
                "url": "https://apply.workable.com/j/AB12CD34EF",
                "city": "Bali",
                "country": "Indonesia",
            },
            {"title": "Software Engineer", "url": "https://example.com/j/1", "city": "Jakarta", "country": "Indonesia"},
        ],
    }
    assert summarise("workable", "ayana", "", workable) == {
        "ats": "workable",
        "board": "ayana",
        "company": "AYANA Hospitality",
        "indonesia": True,
    }
    recruitee = {
        "offers": [
            {
                "title": "Backend Developer",
                "status": "published",
                "careers_url": "https://acme.recruitee.com/o/backend-developer",
                "location": "Amsterdam, Netherlands",
                "company_name": "Acme B.V.",
            }
        ]
    }
    assert summarise("recruitee", "acme", "", recruitee)["company"] == "Acme B.V."
    assert summarise("recruitee", "other", "", recruitee) is None
    assert summarise("recruitee", "acme", "", {"offers": [{**recruitee["offers"][0], "status": "draft"}]}) is None
    feed = teamtailor_feed(
        """<?xml version="1.0"?><rss xmlns:tt="https://teamtailor.com/locations"><channel><title>Wiser</title>
        <item><title>Frontend Developer</title><link>https://wiser.teamtailor.com/jobs/1-frontend</link>
        <tt:locations><tt:location><tt:city>Jakarta</tt:city><tt:country>Indonesia</tt:country></tt:location></tt:locations>
        </item></channel></rss>"""
    )
    assert feed == {
        "name": "Wiser",
        "jobs": [
            {
                "title": "Frontend Developer",
                "link": "https://wiser.teamtailor.com/jobs/1-frontend",
                "location": "Jakarta, Indonesia",
            }
        ],
    }
    assert summarise("teamtailor", "wiser", "", feed) == {
        "ats": "teamtailor",
        "board": "wiser",
        "company": "Wiser",
        "indonesia": True,
    }


def test_workable_search_finds_indonesian_tech_employers_and_their_likely_accounts():
    def row(title, company, website, country="Indonesia"):
        return {"title": title, "company": {"title": company, "website": website}, "location": {"countryName": country}}

    payload = {
        "jobs": [
            row("Software Development Engineer in Test", "Ajaib", "http://www.ajaib.co.id"),
            row("Front Office Manager", "AYANA Hospitality", "https://ayana.com"),
            row("Backend Engineer", "Elsewhere", "https://elsewhere.example", "Singapore"),
            row("DevOps Engineer", "PT Maju Jaya Tbk", ""),
        ]
    }
    assert workable_companies(payload) == {"Ajaib": "http://www.ajaib.co.id", "PT Maju Jaya Tbk": ""}
    assert workable_slugs("Ajaib", "http://www.ajaib.co.id") == ["ajaib"]
    assert workable_slugs("AYANA Hospitality", "ayana.com") == ["ayana", "ayana-hospitality", "ayanahospitality"]
    assert workable_slugs("PT Maju Jaya Tbk", "") == ["maju-jaya", "majujaya"]
    assert same_company("AYANA Hospitality", "Ayana hospitality.") and not same_company("Ajaib", "Ajaib Group")
    assert workable_search_url() == "https://jobs.workable.com/api/v1/jobs?location=Indonesia"
    assert workable_search_url("abc=").endswith("location=Indonesia&pageToken=abc%3D")


def test_teamtailor_feeds_with_a_dtd_are_refused():
    import xml.etree.ElementTree as ElementTree

    import pytest

    bomb = '<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "aaaa">]><rss><channel><title>&a;</title></channel></rss>'
    with pytest.raises(ElementTree.ParseError):
        teamtailor_feed(bomb)


def test_slug_lists_keep_only_valid_board_slugs():
    assert slug_list("greenhouse", ["Acme", "acme", "embed", "../etc", 42, "x" * 81]) == {("greenhouse", "acme"): ""}
    assert slug_list("lever", ["Acme-Robotics"]) == {("lever", "Acme-Robotics"): ""}
    assert slug_list("ashby", {"not": "a list"}) == {}


def test_indonesian_employer_slugs_are_tried_on_every_supported_ats():
    found = guessed_boards("# a comment\n tokopedia \n\nembed\n")
    assert set(found) == {
        (ats, "tokopedia") for ats in ("greenhouse", "lever", "ashby", "workable", "recruitee", "teamtailor")
    }


def test_indonesian_cities_beyond_java_mark_a_board_as_indonesian():
    payload = {
        "jobs": [{"title": "Backend Engineer", "location": "Makassar", "jobUrl": "https://jobs.ashbyhq.com/acme/1"}]
    }
    assert summarise("ashby", "acme", "Acme", payload)["indonesia"] is True

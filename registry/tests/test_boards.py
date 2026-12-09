from boards import (
    canonical_board,
    extract_boards,
    extract_listings,
    kalibrr_companies,
    kalibrr_search_url,
    summarise,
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

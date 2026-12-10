import asyncio
import json

import pytest

from spider import BoardSpider, RegistryShrankError, WorkableSpider, write_registry


def board(name: str, ats: str = "lever") -> dict:
    return {"ats": ats, "board": name, "company": name, "indonesia": False}


def test_writes_a_sorted_registry_without_case_duplicates(tmp_path):
    output = tmp_path / "boards.json"
    written = write_registry([board("b"), board("Acme", "greenhouse"), board("acme", "greenhouse")], output)
    assert [item["board"] for item in written] == ["acme", "b"]
    assert json.loads(output.read_text(encoding="utf8")) == written
    assert not (tmp_path / "boards.json.tmp").exists()


def test_keeps_the_existing_registry_when_a_crawl_finds_too_few_boards(tmp_path):
    output = tmp_path / "boards.json"
    write_registry([board(str(index)) for index in range(10)], output)
    with pytest.raises(RegistryShrankError):
        write_registry([board("only")], output)
    assert len(json.loads(output.read_text(encoding="utf8"))) == 10
    assert len(write_registry([board(str(index)) for index in range(5)], output)) == 5


def test_workable_accounts_wait_for_the_serial_pass_and_keep_their_name_check():
    spider = BoardSpider()
    assert spider._board("lever", "acme", "Acme").url.endswith("/acme?mode=json")
    assert spider._board("workable", "kopi", "") is None
    spider.workable.setdefault("tokobaru", ("Toko Baru", True))

    async def requests():
        return [request async for request in WorkableSpider(spider.workable).start_requests()]

    kopi, toko = asyncio.run(requests())
    assert kopi.url == "https://apply.workable.com/api/v1/widget/accounts/kopi"
    assert kopi.callback.__name__ == "parse_board"
    assert toko.callback.__name__ == "parse_workable_account"
    assert toko.meta["board"] == ("workable", "tokobaru", "Toko Baru")

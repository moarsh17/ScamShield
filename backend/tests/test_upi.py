from app.engine.upi import is_valid_vpa, parse_upi


def test_basic_pay_link():
    u = parse_upi("upi://pay?pa=sbi-kyc-update@ybl&pn=SBI%20Refund&am=4999&cu=INR&tn=Refund")
    assert u.valid and u.scheme == "pay"
    assert u.pa == "sbi-kyc-update@ybl"
    assert u.pn == "SBI Refund"
    assert u.am == 4999.0
    assert u.cu == "INR"
    assert u.tn == "Refund"
    assert u.mc is None and not u.is_merchant


def test_scheme_and_keys_case_insensitive():
    u = parse_upi("UPI://PAY?PA=Shop@OKAXIS&PN=Shop&AM=10.50")
    assert u.valid and u.scheme == "pay"
    assert u.pa == "shop@okaxis"
    assert u.am == 10.5


def test_plus_and_percent_decoding():
    u = parse_upi("upi://pay?pa=a.b@ybl&pn=Ram+Kumar&tn=Dinner%20%26%20drinks")
    assert u.pn == "Ram Kumar"
    assert u.tn == "Dinner & drinks"


def test_missing_payee_is_invalid():
    u = parse_upi("upi://pay?pn=Someone&am=100")
    assert u is not None and not u.valid and u.problem == "missing_payee"


def test_bad_payee_is_invalid():
    u = parse_upi("upi://pay?pa=not-a-vpa&am=100")
    assert not u.valid and u.problem == "bad_payee"


def test_mandate():
    u = parse_upi("upi://mandate?pa=netflix@icici&pn=Netflix&am=499&mc=4899")
    assert u.valid and u.scheme == "mandate"
    assert u.is_merchant


def test_merchant_code():
    assert parse_upi("upi://pay?pa=x@ybl&mc=0000").is_merchant is False
    assert parse_upi("upi://pay?pa=x@ybl&mc=4900").is_merchant is True


def test_bad_amount_ignored():
    u = parse_upi("upi://pay?pa=x@ybl&am=12abc")
    assert u.valid and u.am is None and u.problem == "bad_amount"


def test_non_upi_returns_none():
    assert parse_upi("https://example.com") is None
    assert parse_upi("hello world") is None
    assert parse_upi("") is None
    assert parse_upi(None) is None


def test_unknown_upi_scheme_invalid():
    u = parse_upi("upi://collect?pa=x@ybl")
    assert u is not None and not u.valid and u.problem == "unknown_scheme"


def test_first_param_wins_and_sign():
    u = parse_upi("upi://pay?pa=first@ybl&pa=second@ybl&sign=ABC123")
    assert u.pa == "first@ybl"
    assert u.sign == "ABC123"


def test_vpa_validation():
    assert is_valid_vpa("name.surname-1@okhdfcbank")
    assert is_valid_vpa("9876543210@paytm")
    assert not is_valid_vpa("noatsign")
    assert not is_valid_vpa("a@b.com")
    assert not is_valid_vpa("@ybl")

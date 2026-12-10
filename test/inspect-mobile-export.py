"""Read-only structural validation and visual rendering of synthetic export fixtures."""
from pathlib import Path
from pypdf import PdfReader
import pymupdf

folder = Path(__file__).resolve().parents[1] / "tmp/pdfs/mobile-export-fix"
for kind in ("smape", "mape"):
    target = folder / f"{kind}.pdf"
    reader = PdfReader(target)
    fields = reader.get_fields()
    assert fields["first_name"]["/V"] == "Synthetic"
    assert fields["systolic"]["/V"] == "120"
    extra = "remarks" if kind == "smape" else "last_menstrual_period"
    assert fields[extra]["/V"] == ("Patient note" if kind == "smape" else "2026-10-20")
    for index in range(1, 26):
        assert str(fields[f"history_{index:02}"]["/V"]) == "/No"
    for page in reader.pages:
        for reference in page.get("/Annots", []):
            widget = reference.get_object()
            if widget.get("/Subtype") != "/Widget":
                continue
            parent = widget.get("/Parent")
            field = parent.get_object() if parent else widget
            assert field["/T"] in fields
            assert field.get("/V") == fields[field["/T"]].get("/V")
            normal = widget["/AP"]["/N"].get_object()
            if field.get("/FT") == "/Btn":
                assert len(normal[widget["/AS"]].get_object().get_data()) > 0
            else:
                assert len(normal.get_data()) > 0
    document = pymupdf.open(target)
    assert len(document) == 1
    assert "Synthetic" in document[0].get_text()
    photos = document[0].get_images(full=True)
    assert len(photos) == 1 and photos[0][2:4] == (16, 16)
    placement = document[0].get_image_rects(photos[0][0])[0]
    assert abs(placement.width - 70) < .01 and abs(placement.height - 70) < .01
    assert 495 < placement.x0 < 497 and 159 < placement.y0 < 161
    document[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5)).save(folder / f"{kind}.png")
    print(f"{kind}: canonical values, widget appearances, 26th field and A4 render verified")

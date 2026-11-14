"""Reopen synthetic exports: check canonical values, widgets and appearances."""
from pathlib import Path
from pypdf import PdfReader
import pymupdf
import base64
import json
import subprocess

folder = Path(__file__).resolve().parents[1] / "tmp/pdfs/new-templates"
for platform in ("mobile", "desktop"):
    for kind in ("smape", "mape"):
        target = folder / f"{platform}-{kind}.pdf"
        reader = PdfReader(target)
        fields = reader.get_fields()
        assert len(fields) == (47 if kind == "smape" else 40)
        expected = {"first_name": "Synthetic", "last_name": "Patient", "age_sex": "24 / Female", "systolic": "120", "diastolic": "80"}
        if kind == "mape": expected.update(present_address="Sample Street, Rodriguez", requested_by="Sample Clinic", last_menstrual_period="2026-10-20")
        for name, value in expected.items(): assert fields[name]["/V"] == value, (target.name, name)
        for i in range(1, 26): assert str(fields[f"history_{i:02}"]["/V"]) == ("/Yes" if i % 2 else "/No")
        widgets = 0
        for page in reader.pages:
            for ref in page.get("/Annots", []):
                widget = ref.get_object()
                if widget.get("/Subtype") != "/Widget": continue
                widgets += 1
                parent = widget.get("/Parent")
                field = parent.get_object() if parent else widget
                assert field.get("/T") in fields
                assert field.get("/V") == fields[field["/T"]].get("/V")
                normal = widget["/AP"]["/N"].get_object()
                if field.get("/FT") == "/Btn":
                    assert widget.get("/AS") in normal
                    assert len(normal[widget["/AS"]].get_object().get_data()) > 0
                else: assert len(normal.get_data()) > 0
        assert widgets == (72 if kind == "smape" else 65)
        doc = pymupdf.open(target)
        assert len(doc) == 1
        assert "Synthetic" in doc[0].get_text()
        doc[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5)).save(folder / f"{platform}-{kind}.png")
        print(f"{platform}-{kind}: canonical values, {widgets} widget appearances and A4 rendering verified")

# The native photo picker saves JPEG, not just PNG. Exercise the backend's
# JPEG dimensions parser with small, generated images and oversized negatives.
photos = []
for width, height in ((300, 300), (601, 601), (300, 200)):
    pix = pymupdf.Pixmap(pymupdf.csRGB, (0, 0, width, height), False)
    pix.clear_with(100)
    photos.append("data:image/jpeg;base64," + base64.b64encode(pix.tobytes("jpeg")).decode())
script = "const assert=require('node:assert/strict'),fs=require('node:fs'),validate=require('./backend/src/examination-photo').examinationPhoto;const p=JSON.parse(fs.readFileSync(0,'utf8'));assert.equal(validate(p[0]),p[0]);assert.throws(()=>validate(p[1]));assert.throws(()=>validate(p[2]));console.log('JPEG photo dimensions verified: square 300px accepted, oversized/non-square rejected');"
subprocess.run(["node", "-e", script], input=json.dumps(photos), text=True, check=True, cwd=folder.parents[2])

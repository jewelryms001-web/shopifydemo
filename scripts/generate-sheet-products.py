#!/usr/bin/env python3
"""Generate sheet-products.csv — LookupTables + VariantLibrary + PromptLibrary formulas."""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "sheet-products.csv"
LOOKUP = "LookupTables"
VARIANTS = "VariantLibrary"
PROMPTS = "PromptLibrary"
DISCLOSURES = "DisclosureLibrary"
COLORS = "ColorPalette"
ROWS = 50
COLOR_SEL_COL = "T"  # Colors column = sell-colors picker (user or scrape)

HEADER = [
    "Product URL",
    "Force browser",
    "Vendor",
    "Product category",
    "Variant profile",
    "Variant preset ID",
    "Option 1 name",
    "Option 1 values",
    "Option 2 name",
    "Option 2 values",
    "Option 3 name",
    "Option 3 values",
    "Collection",
    "Title",
    "Description",
    "Product image URL",
    "Competitor price",
    "Competitor currency",
    "Sizes",
    "Colors",
    "Lengths",
    "Scraped variants",
    "Price",
    "SKU",
    "Inventory quantity",
    "Prompt ID",
    "Prompt Title",
    "Prompt Description",
    "Prompt Tags",
    "Prompt SEO title",
    "Prompt SEO description",
    "Prompt Image alt",
    "Prompt Category",
    "Disclosure preset ID",
    "Shopify Category",
    "Disclosures",
    "Status",
    "Tags",
    "SEO title",
    "SEO description",
    "Image alt text",
    "Scrape Status",
    "Scrape method",
    "Source Product URL",
    "QA Status",
    "AI Score",
    "Overlap %",
    "QA Issues",
    "URL handle",
    "Generated Front URL",
    "Generated Back URL",
    "Generated Material URL",
    "Image views status",
    "Model face ID",
    "Generated Image URL",
    "Shopify Image URL",
    "Shopify Product URL",
    "Batch run",
]

PROMPT_COLS = {
    "Prompt Title": "C",
    "Prompt Description": "D",
    "Prompt Tags": "E",
    "Prompt SEO title": "F",
    "Prompt SEO description": "G",
    "Prompt Image alt": "H",
    "Prompt Category": "I",
}

def _col_letter(index_1based: int) -> str:
    """Convert 1-based column index to Excel letter (A, Z, AA, …)."""
    n = index_1based
    letters = ""
    while n:
        n, rem = divmod(n - 1, 26)
        letters = chr(65 + rem) + letters
    return letters


# Derived from HEADER — do not hardcode (Prompt ID moved when scrape columns were added).
PROMPT_ID_COL = _col_letter(HEADER.index("Prompt ID") + 1)

# Men's: /men/, /mens/, Levi-style -mens- / mens- in slug, Spanish hombre. Women's first so /women/ does not inherit men's patterns.
GENDER_FILTER = (
    'IF(REGEXMATCH(LOWER($A{r}),"/women/|/mujer/|womens-"),{L}!$E$2:$E$500="women",'
    'IF(REGEXMATCH(LOWER($A{r}),"/men/|/hombre/|/mens/|-mens-|mens-"),{L}!$E$2:$E$500="men",'
    'IF(REGEXMATCH(LOWER($A{r}),"/kids/|/boys/|/girls/|/children/"),{L}!$E$2:$E$500="kids",1)))'
)

SEARCH_TEXT = 'LOWER($A{r}&" "&$N{r}&" "&$O{r})'


def resolved_preset(r: int) -> str:
    return (
        f'IF($F{r}<>"",$F{r},IFERROR(INDEX(FILTER({VARIANTS}!$A$2:$A$500,'
        f'{VARIANTS}!$B$2:$B$500=$E{r}),1),"uk-shirts"))'
    )


def variant_field(r: int, lib_col: str) -> str:
    key = resolved_preset(r)
    return (
        f'=IF($A{r}="","",IFERROR(INDEX(FILTER({VARIANTS}!{lib_col}$2:{lib_col}$500,'
        f'{VARIANTS}!$A$2:$A$500={key}),1),""))'
    )


def variant_field_inner(r: int, lib_col: str) -> str:
    """Library lookup without leading = for nesting."""
    key = resolved_preset(r)
    return (
        f'IFERROR(INDEX(FILTER({VARIANTS}!{lib_col}$2:{lib_col}$500,'
        f'{VARIANTS}!$A$2:$A$500={key}),1),"")'
    )


def option_values_formula(r: int, option_index: int, lib_col: str) -> str:
    """Option values: when option is Color, use sell-colors column (T) when set."""
    name_col = {1: "G", 2: "I", 3: "K"}[option_index]
    lib = variant_field_inner(r, lib_col)
    return (
        f'=IF($A{r}="","",IF(${name_col}{r}="Color",'
        f'IF(${COLOR_SEL_COL}{r}<>"",${COLOR_SEL_COL}{r},{lib}),{lib}))'
    )


def _base_match(r: int, table_type: str, value_col: str) -> str:
    g = GENDER_FILTER.format(r=r, L=LOOKUP)
    return (
        f'( {LOOKUP}!$A$2:$A$500="{table_type}" )*'
        f'( {LOOKUP}!$B$2:$B$500<>"" )*'
        f'( {LOOKUP}!{value_col}$2:{value_col}$500<>"" )*'
        f'ISNUMBER(SEARCH({LOOKUP}!$B$2:$B$500,{SEARCH_TEXT.format(r=r)}))*'
        f'{g}'
    )


def priority_lookup(r: int, table_type: str, value_col: str) -> str:
    cond = _base_match(r, table_type, value_col)
    return (
        f'=IF($A{r}="","",IFERROR(INDEX(SORT(FILTER({{'
        f'{LOOKUP}!{value_col}$2:{value_col}$500,{LOOKUP}!$D$2:$D$500}},'
        f'{cond}),2,TRUE),1,1),""))'
    )


def vendor_formula(r: int) -> str:
    return (
        f'=IF($A{r}="","",IFERROR(INDEX(FILTER({LOOKUP}!$K$2:$K$500,'
        f'({LOOKUP}!$A$2:$A$500="vendor_map")*({LOOKUP}!$L$2:$L$500<>"")*'
        f'ISNUMBER(SEARCH({LOOKUP}!$L$2:$L$500,LOWER($A{r})))),1),""))'
    )


def prompt_formula(r: int, lib_col: str) -> str:
    return (
        f'=IF($A{r}="","",IFERROR(INDEX(FILTER({PROMPTS}!{lib_col}$2:{lib_col}$500,'
        f'{PROMPTS}!$A$2:$A$500=IF(${PROMPT_ID_COL}{r}="","default",${PROMPT_ID_COL}{r})),1),""))'
    )


def sizes_display_formula(r: int) -> str:
    """Show option1 values when option1 is a size field (scrape may overwrite)."""
    return (
        f'=IF($A{r}="","",IF(OR($G{r}="Size",$G{r}="Waist",$G{r}="UK Size",$G{r}="US Size"),$H{r},""))'
    )


def colors_effective_formula(r: int) -> str:
    """Read-only helper: shows effective color list (sell picker or library)."""
    return (
        f'=IF($A{r}="","",IF(${COLOR_SEL_COL}{r}<>"",${COLOR_SEL_COL}{r},'
        f'IF($I{r}="Color",$J{r},IF($K{r}="Color",$L{r},IF($G{r}="Color",$H{r},"")))))'
    )


def lengths_display_formula(r: int) -> str:
    return f'=IF($A{r}="","",IF($I{r}="Length",$J{r},IF($K{r}="Length",$L{r},"")))'


def _disclosure_search_text(r: int) -> str:
    """URL + category + title + description — keyword match source."""
    return f'LOWER($A{r}&" "&$D{r}&" "&$N{r}&" "&$O{r})'


def disclosure_preset_id_formula(r: int) -> str:
    """AH — auto preset id (shirt/jean/shoe). Type here to override."""
    search = _disclosure_search_text(r)
    return (
        f'=IF($A{r}="","",LET('
        f'search,{search},'
        f'by_kw,IFERROR(INDEX(SORT(FILTER({{'
        f'{DISCLOSURES}!$A$2:$A$500,{DISCLOSURES}!$D$2:$D$500}},'
        f'({DISCLOSURES}!$C$2:$C$500<>"")*'
        f'ISNUMBER(SEARCH({DISCLOSURES}!$C$2:$C$500,search))),'
        f'2,TRUE),1,1),""),'
        f'by_pf,IFERROR(INDEX(FILTER({DISCLOSURES}!$A$2:$A$500,'
        f'{DISCLOSURES}!$B$2:$B$500=$E{r}),1),""),'
        f'IF(by_kw<>"",by_kw,IF(by_pf<>"",by_pf,"uk-general"))))'
    )


def disclosure_formula(r: int) -> str:
    """AJ — disclosure text from DisclosureLibrary via preset id in AH."""
    return (
        f'=IF($A{r}="","",IFERROR(INDEX(FILTER({DISCLOSURES}!$E$2:$E$500,'
        f'{DISCLOSURES}!$A$2:$A$500=$AH{r}),1),""))'
    )


def build_row(sheet_row: int, url: str = "", preset_id: str = "", prompt_id: str = "") -> list:
    row = [""] * len(HEADER)
    row[0] = url
    row[2] = vendor_formula(sheet_row)
    row[3] = priority_lookup(sheet_row, "product_type_map", "F")
    row[4] = priority_lookup(sheet_row, "product_type_map", "G")
    row[5] = preset_id
    row[6] = variant_field(sheet_row, "C")
    row[7] = option_values_formula(sheet_row, 1, "D")
    row[8] = variant_field(sheet_row, "E")
    row[9] = option_values_formula(sheet_row, 2, "F")
    row[10] = variant_field(sheet_row, "G")
    row[11] = option_values_formula(sheet_row, 3, "H")
    row[12] = priority_lookup(sheet_row, "collection_map", "H")
    row[HEADER.index("Sizes")] = sizes_display_formula(sheet_row)
    # Colors = sell-colors picker (user dropdown or scrape pre-fill). Empty = all library colors.
    row[HEADER.index("Colors")] = ""
    row[HEADER.index("Lengths")] = lengths_display_formula(sheet_row)
    row[HEADER.index("Prompt ID")] = prompt_id
    for col_name, lib_col in PROMPT_COLS.items():
        row[HEADER.index(col_name)] = prompt_formula(sheet_row, lib_col)
    row[HEADER.index("Disclosure preset ID")] = disclosure_preset_id_formula(sheet_row)
    row[HEADER.index("Disclosures")] = disclosure_formula(sheet_row)
    return row


def _assert_balanced_formulas(rows: list[list[str]]) -> None:
    for i, row in enumerate(rows[1:], start=2):
        for col in ("Disclosure preset ID", "Disclosures"):
            formula = row[HEADER.index(col)]
            if not formula.startswith("="):
                continue
            opens, closes = formula.count("("), formula.count(")")
            if opens != closes:
                raise ValueError(
                    f"Row {i} {col}: unbalanced parens ({opens} open, {closes} close)"
                )


def _assert_prompt_id_column(rows: list[list[str]]) -> None:
    """Prompt formulas must read Prompt ID column, not Inventory quantity (Y)."""
    inv_col = _col_letter(HEADER.index("Inventory quantity") + 1)
    prompt_cols = [
        "Prompt Title",
        "Prompt Description",
        "Prompt Tags",
        "Prompt SEO title",
        "Prompt SEO description",
        "Prompt Image alt",
        "Prompt Category",
    ]
    wrong = f"${inv_col}"
    right = f"${PROMPT_ID_COL}"
    if PROMPT_ID_COL == inv_col:
        raise ValueError("Prompt ID and Inventory quantity share the same column letter")
    for i, row in enumerate(rows[1:], start=2):
        for col in prompt_cols:
            formula = row[HEADER.index(col)]
            if wrong in formula and right not in formula:
                raise ValueError(
                    f"Row {i} {col}: formula uses {wrong} (inventory) instead of {right} (Prompt ID)"
                )


# (url, variant_preset_id, prompt_id) — preset_id optional override
PRODUCT_SEEDS = [
    (
        "https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00",
        "",
        "mango-linen-qa90",
    ),
    (
        "https://www.levi.co.za/products/levis%C2%AE-mens-518%E2%84%A2-slim-jeans-black",
        "",
        "mens-jeans-qa90",
    ),
    (
        "https://www.gap.com/browse/product.do?pid=912699032&vid=1&pcid=1066503&cid=1066503#pdp-page-content",
        "",
        "mens-knit-qa90",
    ),
    (
        "https://www.riverisland.com/p/grey-muscle-fit-textured-long-sleeve-shirt-371148",
        "",
        "mens-shirt-qa90",
    ),
    (
        "https://bienscollection.com/collections/tops-and-shirts/products/ipekyol-fabric-mix-embroidered-shirt",
        "",
        "mens-shirt-qa90",
    ),
    (
        "https://bienscollection.com/collections/dresses/products/ipekyol-pink-linen-dress",
        "",
        "womens-dress-qa90",
    ),
    (
        "https://www.gooseberry.ie/product-page/wild-pony-long-sleeve-t-shirt",
        "",
        "mens-tee-qa90",
    ),
    (
        "https://www.gooseberry.ie/product-page/colorful-standard-crewneck-marine-blue",
        "",
        "mens-tee-qa90",
    ),
    (
        "https://www.tedbaker.com/products/straightlegtrousers-brown-chocolate?sb_ref=eyJsZXZlbHMiOlt7Im5hbWUiOiJXb21lbidzIE5ldyBBcnJpdmFscyAtIFVTIiwidXJsIjoiL2NvbGxlY3Rpb25zL3dvbWVucy1uZXciLCJoYW5kbGUiOiJ3b21lbnMtbmV3In1dfQ%3D%3D",
        "",
        "womens-trouser-qa90",
    ),
    (
        "https://www.tedbaker.com/products/dornan-lt-green?sb_ref=eyJsZXZlbHMiOlt7Im5hbWUiOiJNZW4ncyBMdXh1cnkgR2lmdHMiLCJ1cmwiOiIvY29sbGVjdGlvbnMvbWVucy1sdXh1cnktZ2lmdHMiLCJoYW5kbGUiOiJtZW5zLWx1eHVyeS1naWZ0cyJ9XX0%3D",
        "",
        "mens-shirt-qa90",
    ),
    (
        "https://alemais.com/products/ace-silk-scarf-dress",
        "",
        "womens-dress-qa90",
    ),
    (
        "https://alemais.com/collections/fall-26/products/carrie-mini-dress",
        "",
        "womens-dress-qa90",
    ),
    (
        "https://us.sirthelabel.com/collections/dresses/products/arisa-maxi-dress-polka-dot-nero",
        "",
        "womens-dress-qa90",
    ),
]


def main():
    rows = [HEADER]
    for i, (url, preset_id, prompt_id) in enumerate(PRODUCT_SEEDS, start=2):
        rows.append(build_row(i, url, preset_id=preset_id, prompt_id=prompt_id))
    for i in range(len(PRODUCT_SEEDS) + 2, ROWS + 2):
        rows.append(build_row(i))

    _assert_balanced_formulas(rows)
    _assert_prompt_id_column(rows)

    with OUT.open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    print(f"Wrote {OUT} — VariantLibrary drives options; user sets Variant preset ID only")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Single source of truth for Google Sheet IDs used by workflow + patch scripts."""

# Spreadsheet (file) ID — unchanged
SPREADSHEET_ID = "1iV7qRLtQ0hLrDUd6MA8cJCLz36kliDB28C3Y1rvX8JQ"

# Master_Sheetv1 tab gid (user sheet)
SHEET_GID = "736825037"

SHEET_URL = (
    f"https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}/edit?gid={SHEET_GID}"
)

TRIGGER_URL = "={{ $('Google Sheets Trigger').first().json['Product URL'] }}"
SKU_VALIDATE = "={{ $('Validate sheet row').first().json.validated_sku }}"
SKU_ACTIVE = "={{ $('Active product row').first().json.validated_sku }}"

# Columns written by Update sheet scraped (must match Prepare sheet scrape write)
SCRAPE_WRITE_COLUMNS = {
    "SKU": SKU_VALIDATE,
    "Product URL": TRIGGER_URL,
    "Title": "={{ $json.Title }}",
    "Description": "={{ $json.Description }}",
    "Product image URL": "={{ $json['Product image URL'] }}",
    "Competitor price": "={{ $json['Competitor price'] }}",
    "Competitor currency": "={{ $json['Competitor currency'] }}",
    "Sizes": "={{ $json.Sizes }}",
    "Colors": "={{ $json.Colors }}",
    "Scraped variants": "={{ $json['Scraped variants'] }}",
    "Tags": "={{ $json.Tags }}",
    "Scrape Status": "={{ $json['Scrape Status'] }}",
    "Source Product URL": "={{ $json['Source Product URL'] }}",
    "Scrape method": "={{ $json['Scrape method'] }}",
}

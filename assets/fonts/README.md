Noto Sans (Regular, Bold), by Google, licensed under the SIL Open Font License 1.1
(https://openfontlicense.org). Subset (Latin, Latin Extended, Greek, Cyrillic, punctuation; no hinting) from the
`@expo-google-fonts/noto-sans` npm package with fonttools `pyftsubset`, to keep PDFs small.
pdf-lib's own subsetting drops glyphs with this font, so the PDF code embeds these files whole.
Used only to draw certificate PDFs (Latin-script names). Gurmukhi names are shown on the
HTML certificate page, where the browser shapes Gurmukhi correctly.

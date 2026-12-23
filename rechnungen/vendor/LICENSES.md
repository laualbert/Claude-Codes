# Verwendete Fremdsoftware

Alle Bibliotheken liegen lokal im Ordner `vendor/` bzw. eingebettet in `js/assets.js`.
Die App lädt zur Laufzeit nichts von fremden Servern.

| Komponente | Version | Lizenz | Quelle |
|---|---|---|---|
| pdf-lib (`pdf-lib.min.js`) | 1.17.1 | MIT, © 2019 Andrew Dillon | https://github.com/Hopding/pdf-lib |
| @pdf-lib/fontkit (`fontkit.umd.min.js`) | 1.1.1 | MIT, © 2019 Devon Govett, Andrew Dillon | https://github.com/Hopding/fontkit |
| qrcode-generator (`qrcode.js`) | 1.4.4 | MIT, © 2009 Kazuhiko Arase | https://github.com/kazuhikoarase/qrcode-generator |
| Schrift Inter (Teilmenge in `js/assets.js`) | 4.x | SIL Open Font License 1.1, © 2016 The Inter Project Authors | https://github.com/rsms/inter |
| Schrift Caladea (Teilmenge in `js/assets.js`, Design „Klassisch“) | 1.x | SIL Open Font License 1.1, © 2012 The Caladea Project Authors | https://github.com/huertatipografica/Caladea |

## MIT-Lizenz (pdf-lib, fontkit, qrcode-generator)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of
the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## SIL Open Font License 1.1 (Inter)

Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
Der vollständige Lizenztext liegt in `vendor/OFL-Inter.txt` bzw. `vendor/OFL-Caladea.txt`.

PREAMBLE – The goals of the Open Font License (OFL) are to stimulate worldwide development of collaborative font
projects, to support the font creation efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership with others. The OFL allows the licensed
fonts to be used, studied, modified and redistributed freely as long as they are not sold by themselves. The fonts,
including any derivative works, can be bundled, embedded, redistributed and/or sold with any software provided that
any reserved names are not used by derivative works. The fonts and derivatives, however, cannot be released under
any other type of license.

Die eingebettete Datei ist eine Teilmenge (lateinische Schriftzeichen) mit Tabellenziffern, erzeugt mit
`tools/build_assets.sh`. Sie wird nur innerhalb der App und eingebettet in erzeugte PDFs verwendet.

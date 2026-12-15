# Kelime listesi kürasyonu

`words_fixed.js` elle düzenlenmez; bu klasördeki girdilerden üretilir:

```
node scripts/word-curation/build.js <canli-dokum.json> --write
```

| Dosya | Ne işe yarar |
| --- | --- |
| `removals.json` | Listeden çıkarılan özel isimler, şehirler, ülkeler, milliyetler, markalar, argo ve bozuk kayıtlar |
| `inflections.json` | Çekimli biçimler: gerçek kelime olarak tutulanlar (`keep`) ve tekile çevrilenler (`toSingular`) |
| `meanings.tsv` | Mevcut kelimelerde düzeltilen Türkçe anlamlar (`term<TAB>anlam`) |
| `examples.tsv` | Örnek cümlesi olmayan mevcut kelimelere yazılan örnekler |
| `additions/*.tsv` | YDT kaynaklarında olup listede olmayan kelimeler (`term<TAB>anlam<TAB>ipucu<TAB>örnek[<TAB>seviye]`) |
| `levels-manual.json` | Referanslarda olmayan kelimelerin seviyeleri ve referansı düzelten `overrides` |
| `ydt-sources.json` | YDT/YDS kaynak listelerinin yalnızca başlık sözcükleri (anlam/örnek alınmadı) |
| `reference/` | CEFR-J ve Octanove seviye listeleri (atıf: `reference/README.md`) |
| `report.json` | Son derlemede neyin neden değiştiğinin dökümü |

Seviye önceliği: `overrides` → CEFR-J/Octanove (en düşük seviye) → EnglishAFL → `levels-manual.json` → TSV seviyesi → C2.
`ydt: true` işareti, kelimenin (veya İngiliz/Amerikan yazım varyantının) YDT kaynak listelerinden birinde geçtiğini gösterir.

Canlı veritabanını güncellemek için `scripts/word-curation/migrate.js` kullanılır (önce dry-run, sonra `--apply`; uygulamadan önce otomatik yedek alır).

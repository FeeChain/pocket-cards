# 授權與來源 · Third-party notices

本專案的 MIT 授權適用於專案程式碼及原創示例插圖，不會取代第三方程式碼、教材、圖片或模型的授權。

The project MIT License covers project code and original sample illustrations. It does not relicense third-party dependencies, curricula, pictures, or model weights.

| Component | Use | License / attribution |
| --- | --- | --- |
| OpenCC JavaScript 1.4.2 | Simplified/Traditional conversion in the desktop editor | [Vendored license](app/dist/vendor/opencc/LICENSE), [Apache 2.0](app/dist/vendor/opencc/Apache-2.0.txt), [dependency notices](app/dist/vendor/opencc/THIRD_PARTY_LICENSES.md), [source record](app/dist/vendor/opencc/SOURCE.txt) |
| Python qrcode | Local connection QR codes | [Vendored BSD/MIT notices](app/vendor/QRCODE-LICENSE.txt) |
| fake-indexeddb 6.2.4 | Development tests only | Apache-2.0, distributed through npm with its LICENSE |
| Original sample SVG illustrations | Bundled starter cards | Project MIT License |

The sample libraries store their source information in each card's `source` field. Some common Traditional Chinese words were selected with reference to an [Oxford Hong Kong public preschool leaflet](https://www.oupchina.com.hk/education/pre-school/services/ncs-leaflet-25-26.pdf). The illustrations are original; no scanned Oxford flashcards or full Oxford curriculum is bundled. Other sample words and sentences were independently assembled. The project is not affiliated with Oxford.

## Optional imported libraries and local models

These resources are **not bundled as a full library or model download** in this repository. If you import or redistribute material using them, keep its own terms and attribution, including the card's `imageCredit` and `source` fields:

- ARASAAC pictograms: Sergio Palao / Gobierno de Aragón / [ARASAAC](https://arasaac.org), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Do not apply the project MIT License to these images.
- OpenMoji illustrations: [OpenMoji contributors](https://openmoji.org/), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- CC-CEDICT dictionary data: [MDBG / CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cedict), CC BY-SA 4.0.
- Locally generated pictures: retain model/generation provenance and review the relevant model's terms. The included Android screenshot uses a locally generated Z-Image Turbo illustration; it is an example from a custom library.
- The optional raster helper uses [MFLUX](https://github.com/filipstrand/mflux) and the [Z-Image Turbo 4-bit model](https://huggingface.co/filipstrand/Z-Image-Turbo-mflux-4bit). Their code and model licenses remain separate. No model weights are committed here.

References to Education Bureau, Cambridge, or other learning lists describe possible library sources, not an endorsement or a blanket grant to redistribute their materials.

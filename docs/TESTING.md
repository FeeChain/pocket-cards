# 測試記錄 · Testing notes

## Public-source checks

The public test suite uses the bundled sample vocabulary, not private family records. It covers:

- Independent group selections and progress across switching, restart, imports, backup restore and catalog sync.
- Transaction failure rollback and invalid-input rejection.
- Each selected card appearing once per shuffled round; order and current position surviving restart.
- Hidden-picture defaults, temporary reveal, next/previous card behaviour and saved settings.
- Deferring sync while editing or studying so drafts and active sessions are not replaced.
- Saving text before optional image generation, including generation failure.
- Server revision conflicts, atomic saves, backup contents and text-only words bypassing image models.

Run `npm ci --ignore-scripts` followed by `npm test` from the repository root. The release preparation also checks a fresh isolated server data folder, the Android source build, APK signature validity, and equality of the rebuilt mobile assets with the published APK.

## Android 0.4.6 emulator checks

The signed APK was exercised on **Android 16 / API 36**, using an emulator with a **OnePlus 12 screen profile: 1440 × 3168, density 560**. This is an Android emulator, **not an actual OnePlus device or an OxygenOS 16.0.10 image**. The app declares Android 8.0 as its minimum; other versions have not all been individually tested.

Verified flows:

- Upgrade an existing installation while retaining multiple saved learning groups.
- Sync a large illustrated custom catalog, without losing saved group selections.
- Choose a recommended level, start a shuffled session, reveal an illustration and move to another card.
- Change between landscape and portrait from the home screen and card reader.
- Stop the computer service, restart the emulator, and continue offline with pictures, selections and position preserved.
- Export a full phone backup and compare its catalog and learning state with the expected data.

The custom large test catalog is not bundled in this public repository. The public starter has 27 cards per language. See the README for the scope of the downloadable app and sample content.

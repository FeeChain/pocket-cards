# 口袋字卡 · Pocket Cards

**無廣告 · 完全免費 · Android 可用**

**Ad-free · Free to use · Available on Android**

為香港幼稚園及小學低年級家庭設計的簡單字卡 App。把不方便攜帶的一大疊紙字卡放進手機，讓孩子隨時認字，家長自己決定學甚麼、學多少。

A simple flashcard app designed for Hong Kong kindergarten and early primary school families. Carry your child's cards on a phone, practise anywhere, and choose the learning pace yourself.

**[下載 Android APK · Download Android APK](https://github.com/FeeChain/pocket-cards/releases/latest/download/pocket-cards-0.4.6.apk)** · [版本紀錄 · Releases](https://github.com/FeeChain/pocket-cards/releases) · [English instructions](#english)

![口袋字卡在 Android 模擬器橫向顯示文字與輔助圖片](docs/android-landscape.png)

*橫屏學習示例，使用自訂詞庫及本機 AI 圖片；截圖中的完整分級詞庫不隨公開版附送。Landscape example with a custom library and a locally generated illustration; the full library shown is not bundled.*

## 繁體中文

### 為認字而做，功能保持簡單

- **沒有廣告、沒有訂閱、沒有付費解鎖，也不需要註冊帳號。**
- **繁體中文、簡體中文、英文**三套獨立詞庫，可自行新增或更換內容。
- 左邊文字、右邊圖片，支援橫屏及直屏。圖片預設隱藏，先認字再揭圖；家長可在設定更改。
- 每輪隨機出卡。可保留多個學習組，每組的選卡範圍、順序及進度分開保存。
- 在電腦管理字詞和圖片；輸入簡體中文也可轉成繁體。手機與電腦在同一 Wi-Fi 時自動連接並同步詞庫，無須輸入一長串連接碼。
- 同步後可離線學習。學習組可直接在手機建立；手機學習組和進度保存在手機，**目前不會反向同步至電腦**，可用匯出備份保存。
- 支援分級詞庫及按級選卡，例如每級約 100 詞。家長亦可跳級或自行選卡；分級屬學習建議，並非官方課程認證。

### 安裝與開始使用

1. 在 Android 手機下載上面的 APK，打開檔案並按系統提示允許此來源安裝。最低版本為 Android 8.0。
2. 打開「口袋字卡」，選擇詞庫、建立學習組，便可用內置示例開始認字。
3. 如要管理自己的詞庫，在電腦安裝 Python 3.9 或以上，下載本倉庫並解壓，在專案資料夾執行：

   ```sh
   python3 app/serve.py
   ```

   Windows 可使用 `py -3 app/serve.py`。管理頁會自動開啟，亦可手動打開 <http://localhost:8765/admin.html>。
4. 保持電腦服務運行，手機與電腦連上同一個可互通的家用 Wi-Fi，再打開手機 App，即可同步。離開家後可繼續離線學習。

日常使用不需要租伺服器、不需要域名，也沒有雲端 API 費用。電腦只需在修改及同步詞庫時開啟。同步服務設計用於可信任的家用區域網絡。

已安裝同一來源的舊版時，直接覆蓋更新即可；**不要先解除安裝**，以免移除手機上的學習記錄。亦可先在 App 匯出備份。

### 詞庫與圖片

公開版內置 **81 張示例卡：繁體、簡體、英文各 27 張**，包括常見詞及短句，配有自製簡筆插圖。軟件與詞庫分開，可以按照學校教學內容或孩子程度自行擴充；不附送個人學習記錄、學校照片或完整出版社教材。

建議先學日常物品、動作和直觀概念，再學抽象詞。不好配圖的單字可改成常用詞，例如「奶 → 牛奶」；難以準確圖示的虛詞可保留純文字。

已有圖片可直接使用；亦可選擇在電腦連接本地 AI 繪圖，不需付費 API。模型需另行安裝，會佔用儲存空間和電腦資源，生成後由家長檢查是否準確。詳見 [本地 AI 與開發說明](docs/DEVELOPMENT.md)。

這是獨立家庭專案，與牛津、教育局及其他教材機構沒有隸屬或認證關係。圖片及參考資料的來源應隨詞庫保留，詳見 [授權與來源](THIRD_PARTY_NOTICES.md)。

## English

### Built for reading practice

- **No ads, subscriptions, paid unlocks, or account registration.**
- Separate **Traditional Chinese, Simplified Chinese, and English** libraries; add or replace your own content.
- Large text beside an optional illustration, in portrait or landscape. Pictures are hidden by default so children can try reading first; parents can change this setting.
- Cards shuffle each round. Keep multiple learning groups with independent selections, order, and progress.
- Edit words and pictures on your computer, including Simplified-to-Traditional conversion. The Android app discovers the computer and syncs libraries over the same home Wi-Fi, without typing connection codes.
- Study offline after syncing. Create learning groups on the phone; **phone groups and progress currently stay on the phone rather than syncing back to the computer**. Export a backup to keep a separate copy.
- Supports graded libraries, such as roughly 100 words per level, as well as custom selections. Levels are learning suggestions, not an officially certified curriculum.

### Get started

1. [Download the Android APK](https://github.com/FeeChain/pocket-cards/releases/latest/download/pocket-cards-0.4.6.apk), open it on your phone, and allow installation from that source when Android asks. Requires Android 8.0 or later.
2. Open Pocket Cards, choose a library, and create a learning group. The included sample cards work immediately.
3. To edit your own library, install Python 3.9+, download this repository, and run `python3 app/serve.py` from the project directory (`py -3 app/serve.py` on Windows). Open <http://localhost:8765/admin.html> if the editor does not open automatically.
4. Keep the computer service running and connect both devices to the same home Wi-Fi. Open the phone app to sync, then continue learning offline anywhere.

No rented server, domain, or cloud API subscription is needed for normal use. The computer only needs to be running while editing or syncing. The sync service is intended for a trusted home LAN.

To update an existing installation from this publisher, install the new APK over it. **Do not uninstall first**, because uninstalling removes local learning records. You can export a backup from the app first.

### Libraries, pictures, and development

The public starter contains **81 sample cards: 27 in each language**, with simple original illustrations. It is a starting point, not a complete school curriculum. Personal learning records, school photos, and complete publisher materials are not included.

Start with everyday objects, actions, and concrete concepts, then introduce abstract words. Use a familiar word when a single character is difficult to illustrate, such as 奶 → 牛奶. Keep text-only cards when an image would be misleading.

Optional local AI runs on the computer and requires a separately installed model, storage, and computing resources. It does not require a paid API; parents should review generated pictures. See [development and local AI](docs/DEVELOPMENT.md) and [testing notes](docs/TESTING.md).

This independent family project is not affiliated with or endorsed by Oxford, the Hong Kong Education Bureau, or other curriculum providers. Keep source and image credits with imported libraries. See [third-party notices](THIRD_PARTY_NOTICES.md).

## 授權 · License

Project code and original bundled sample illustrations are available under the [MIT License](LICENSE). Third-party code, imported learning materials, images, and model weights retain their respective licenses; the MIT License does not replace those terms.

歡迎透過 [Issues](https://github.com/FeeChain/pocket-cards/issues) 回報問題或提出簡單實用的改進。Bug reports and practical suggestions are welcome.

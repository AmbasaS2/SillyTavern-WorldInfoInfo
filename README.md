# 📚 WorldInfo Info (Sloth)

<!-- Branding update: WorldInfo Info (Sloth); existing installation URL, commands and settings are unchanged. -->

**WorldInfo Info (Sloth) is a SillyTavern extension for inspecting the lorebook entries verified as inserted in the current roleplay request, reading their contents, and checking recorded activation reasons without leaving the chat.**

This is a fork of [aikohanasaki's WorldInfo Info](https://github.com/aikohanasaki/SillyTavern-WorldInfoInfo), itself based on [LenAnderson's original WorldInfo Info](https://github.com/LenAnderson/SillyTavern-WorldInfoInfo). The floating book, activation list and keyword/recursion report are the work this fork builds upon. Thank you to both authors for making this workflow possible.

[한국어 안내 ↓](#korean) / [Four-extension guide / 4종 연동 설명서](docs/four-extensions-guide.md)

**Use this when you want to see what actually went into your RP, not change what is injected.**

## 📥 Install this fork

[Download on GitHub](https://github.com/AmbasaS2/SillyTavern-WorldInfoInfo)

```txt
https://github.com/AmbasaS2/SillyTavern-WorldInfoInfo
```

Open SillyTavern's extension installer, paste the URL, install, and reload.

This fork uses the same internal identifier as the existing WorldInfo Info. Remove the existing extension before installing this fork.<br />Don't run both at once!

## Who is this for? ✍️(◔◡◔)

- 👀 Anyone who wants to see which entries from which lorebooks were **actually inserted** into this reply's request.
- 🔎 Anyone who wants to know **why an entry activated**, or why it activated but didn't make it into the request.
- 🧮 Anyone who wants to see the total lore tokens, their share of the input, and which books take up the most space.
- 📌 Anyone who wants to check the remaining Sticky rounds and where lore is inserted in the prompt.
- 📖 Anyone who wants to read activated lore without leaving the chat or opening the editor.
- 🌐 Anyone who wants to read saved translations from Lorebook Manager (original and Sloth fork) or Cherry&Solti's lorebook translator (RT). Only these three extensions' saved translations are supported.

## ⚡ Quick start

Roleplay as usual and the book button will show the number of lore entries verified as inserted.<br />
Open the book and tap the entry you're curious about. That's it!

Want to know why an entry actually activated?<br />
Right-click the book (long-press on mobile) and select **View Lore Insight**!

## 📖 How to use

> These illustrations are based on the actual UI structure, not screenshots. Lorebooks and values are examples.

### ① Send a chat message and open the book

Send a chat message as usual, and SillyTavern loads lore for the next reply.<br />
If at least one entry is verified in the request immediately before sending, a number badge appears on the book button.<br />
The number is the **count of verified inserted lore entries** for this normal RP generation.

Tap the book button to open the list of verified inserted lore.

<img src="assets/readme/final/en/wii-ui-activated-lore-mobile-wide.svg" width="560" alt="Floating book and verified lore" />

**Using Chat Top Bar?**<br />
Enable **Show book button in Chat Top Bar** in the book settings.<br />
Click the book to open a drawer directly below the bar.<br />
Lorebooks, chat messages and Author’s Note appear in separate cards without changing the injection order.<br />
The completed token estimate appears at the top when token display is enabled.

<img src="assets/readme/final/en/wii-docked-lore-mobile.svg" width="360" alt="Mobile example of the docked lore drawer" />

#### What you can see in the list

- **Lorebook names and entry titles:** which entries from which books were called, and in what order.
- **Activation strategy icons:**<br />🔵 Constant<br />🟢 Normal (keyword)<br />🔗 Vectorized and other configured strategies.<br />(With Lorebook Ordering (Sloth / STLO fork), verified Jev entries are marked 🔮.)
- **Remaining Sticky rounds:**<br />A marker such as 📌 3 tells you how many more messages the entry's activation remains active.<br />(It does not guarantee insertion into every request.)
- **Injected lore token total:**<br />If enabled, the estimate appears after the reply finishes and the list is opened.<br />The floating list shows it at the bottom.<br />The Chat Top Bar drawer shows it in the header.<br />**Off by default.**<br />It counts verified inserted lore, not the entire prompt.

> [!NOTE]
> **Which reply is this based on?**
>
> The most recent normal RP generation.<br />
> An activated entry appears in the book list only when insertion into the pre-send Chat Completion request is verified.<br />
> This also applies to outlets.<br />
> After refreshing or switching chats, generate another reply.<br />
> You can still open a saved keyword report with `/wi-report`.
>
> **An entry met its activation conditions but isn't in the list?**<br />
> Check Lore Insight for verified omission reasons and the unverified-insertion count.

---

### ② Tap the lore entry you're curious about

By default, tapping an entry title opens a read-only reader over the chat.<br />
You can see its title, the actual activation reason recorded this time, and its Markdown-rendered body (which means it looks nice).

The reader shows the full currently stored lore entry.<br />
Even if STLO's partial injection feature inserted only part of the body, the reader displays the full stored text.

Drag the reader's header to move it.<br />
Desktop and mobile positions are remembered separately.

<img src="assets/readme/final/en/wii-ui-lore-reader-mobile-wide.svg" width="560" alt="Lore reader" />

#### 🌐 Already translated the lore with a supported extension?

- **Lorebook Manager (original and Sloth fork):** read saved title and body translations.
- **Cherry&Solti's lorebook translator (RT):** saved body translations are also supported.
- To read the original, right-click the book (long-press on mobile) and check **View original text**.

Reading a saved translation doesn't trigger a new translation request or incur extra cost.

If the original has changed or no valid saved translation is available, the original is displayed.<br />
When linked to Lorebook Library, the library follows its own translation display settings.

#### "Why exactly did this lore activate?" (= the reason for this fork)

The list icon represents the configured activation strategy.<br />
The reader's activation reason shows the **actual cause recorded for this generation**.

For example, a vectorized entry may activate because a keyword matched instead.<br />
That's why the list icon and the recorded reason can differ.

**🟢 Keyword match**<br />
Shows the matched primary keyword and recorded secondary conditions.

**🔵 Always active**<br />
An entry configured to be active at all times.

**🔗 Vector search**<br />
Activated through an actual vector retrieval result.

**📌 Sticky continuation**<br />
A previous activation remains active.

**External activation**<br />
Activated by another extension or feature.

**`@@activate`**<br />
Activated by this directive.

**🔮 Jev**<br />
Selected by Lorebook Ordering (Sloth / STLO fork) and verified as inserted.

**Unknown**<br />
There is not enough recorded evidence to determine the cause.

If an always-active entry is verified in the request through an outlet, the reader can show **🔵 Always active + Via outlet**.<br />
Identical text in another position or transformed text can make exact identification difficult.

- Recorded secondary keywords and activation conditions (including negative conditions such as NOT ANY / NOT ALL) can also be shown.<br />If multiple causes are verified, they can appear together.

---

### ③ Book-button settings

🖥️ On desktop, **right-click** the book button.<br />
📱 On mobile, **long-press** it to open the settings menu.<br />
Tap outside the menu to close it.

<img src="assets/readme/final/en/wii-docked-settings-mobile.svg" width="360" alt="Compact book settings example with Chat Top Bar enabled" />

- [ ] **Group by lorebook:**<br />Groups activated lore by lorebook.<br />Default: On
- [ ] **Show in injection order:**<br />Sorts by injection position and order.<br />When off, sorts by title.<br />Default: On
- [ ] **Show chat message positions:**<br />Shows chat message positions between lore entries.<br />Default: On
- [ ] **Show injected lore token total:**<br />Estimates lore tokens when the list is opened after generation.<br />Default: Off
- [ ] **View original text:**<br />Shows original list titles and original titles and bodies in the built-in reader.<br />Default: Off
- [ ] **Link Lorebook Library:**<br />Opens the entry in the independent library of the compatible Lorebook Manager fork instead of the default floating reader.<br />Default: Off
- [ ] **Show book button in Chat Top Bar:**<br />Moves the book and its verified-entry badge into Chat Top Bar.<br />The option is hidden if Chat Top Bar is not installed.<br />Turning it off restores the floating book and list.<br />When enabled, a compatible STLO hides its own Chat Top Bar shortcut.<br />Budget and Jev statistics remain in STLO Search results.<br />Default: Off
- [ ] **Allow dragging the book button:**<br />Lets you move the floating book button wherever you like.<br />This option is hidden while the book is in Chat Top Bar.<br />Default: Off

- **View Lore Insight:**<br />Opens a separate window showing verified inserted lore, token estimates, verified omissions, and the count and details of entries whose insertion is unverified. (See ④ below!)

Enter `/wi-position-reset` in the chat input to reset the book button's position.

> [!TIP]
> **Want to see where lore is inserted?**
>
> **Group by lorebook OFF**<br />
> **Show in injection order ON / Show chat message positions ON**
>
> See where lore is placed between chat messages without grouping by book.<br />
> Message groups display a count such as **3 msgs**.<br />
> Author's Note is labeled **Author's Note**.

<img src="assets/readme/final/en/wii-ui-message-count-mobile-wide.svg" width="560" alt="Chat message positions" />

---

### ④ "So what actually went in, and how much?"

Right-click the book (long-press on mobile) and select **View Lore Insight**!

Once the pre-send request check is complete, you can open it even while the reply is streaming.<br />
Opening the window automatically estimates tokens.<br />
No separate AI call is made. (It doesn't calculate tokens for a window you haven't opened!)

<img src="assets/readme/final/en/wii-ui-lore-insight-mobile-wide.svg" width="560" alt="Lore Insight" />

#### What can I see?

- **Verified inserted lore:** the number of verified inserted entries.
- **Verified lore token estimate:** the token count estimated from the combined verified bodies.
- **Verified lore share of input:** the approximate share of verified lore in the collected input text.
- **By lorebook / by activation reason:** entry counts and estimated tokens for each book and recorded cause.
- **Inserted lore:** expand to see each entry's activation reason and individual token estimate.

The token count of the combined bodies can differ from the sum of individual estimates.

#### "Why didn't this lore get inserted?"

<img src="assets/readme/final/en/wii-ui-lore-insight-details-mobile-wide.svg" width="560" alt="Insertion evidence and omission reasons" />

> **Inserted lore**<br />Entries verified as inserted in the request immediately before sending.

> **Activated but not inserted**<br />Entries that activated but were verified as omitted, for example because the preset insertion section was disabled or the entry was excluded during input assembly.

> **Insertion unverified**<br />When the insertion route or evidence is insufficient, the count and a collapsed detail list are shown.<br />**Unverified does not mean not inserted!**

> **Lore that never activated**<br />This extension focuses on verifying insertion of activated entries.<br />Entries that never activated are not listed individually.

Tap an underlined term or activation icon.<br />
Its explanation will expand.<br />
You can inspect the recorded evidence for confirmed insertions and omissions. Display and capture limits apply.

#### 🔮 Also using Lorebook Ordering (Sloth / STLO fork)?

When the relevant records are available, Jev entries can show the **candidate route, selection score, and budget acceptance**.<br />
These are Jev's recorded selection results, not new explanations made up by AI.

Individual measurements of identical text using the same tokenizer can be shared, and verified insertion evidence is passed to the STLO report.<br />
The basic features still work when the extensions are used separately.

#### A little ketchup confession, insurance-policy edition

Token counts are estimates of the text confirmed in SillyTavern immediately before sending.<br />
They are not the provider's actual billed token counts.<br />
Later transformations and request routes without verification evidence are not guaranteed.<br />
If you cannot see hidden lore, the overall input share is not calculated.<br />
Measurements that reach the limits remain unmeasured.<br />
Unmeasured does not mean zero.<br />
Closing the window stops further counting.<br />
Starting a new RP generation, switching chats, or changing the tokenizer prevents previous measurements from being mixed in...

^^

---

### ⑤ Check keyword matches and recursion records (skip if it sounds complicated)

If lore activates unexpectedly, enter this command in the chat input after generation:

```txt
/wi-report
```

This opens the **Lore keyword report**.

#### What the report shows

- Recorded activation-match counts for each keyword and associated lore entries.
- Recorded recursion rounds, entries and keywords for verified inserted lore.<br />Recursion means that one activated entry's body contains another entry's keyword, causing that entry to activate in turn.

### Other commands and report notes

- `/wi-triggered`: returns the last displayed lore list as JSON.
- `/wi-position-reset`: resets the book button's position.

Match counts are recorded activation matches, not how often a word appears in the conversation.<br />
The report gathers keyword and recursion records for verified inserted lore.<br />
For confirmed omissions and the unverified-insertion count, see ④ Lore Insight.

Jev is not included in keyword frequency.<br />
Visibility and reporting of hidden lorebooks follow the applicable permission and hiding rules.

#### Automatic log housekeeping

- Only the latest successfully captured report is saved with the chat, up to 64 KiB.
- When a new report is captured, previous detailed logs and duplicate records are automatically cleaned up.
- If the storage limit is exceeded, the complete report remains readable during the current session.
- If capture is incomplete, the previous saved report is retained.

No separate command is needed.

## 🧩 Works well with

**[Lorebook Ordering (Sloth)](https://github.com/AmbasaS2/SillyTavern-LorebookOrdering)** 🔮

Manage the lorebook input budget by setting each book's importance and other options.<br />
Jev can also judge importance and choose lore to insert.

**How does it work with WorldInfo Info?**<br />
Verified inserted Jev lore is marked 🔮 in the list.<br />
When available, Lore Insight displays the candidate route, selection score, and budget acceptance record, and shares insertion verification and measurement results with the STLO report.

**[Lorebook Manager (Sloth)](https://github.com/AmbasaS2/lore-manager)**

Read and manage lorebooks in a separate, easy-to-read floating window.<br />
Find entries easily on mobile as well.

**How does it work with WorldInfo Info?**<br />
Right-click (or long-press) the book and enable **Link Lorebook Library** to open a verified entry directly in the Manager fork's independent library.<br />
It links by lorebook name and entry UID.<br />
If linking is off or unavailable, the built-in reader opens instead.

Saved translations can be read from compatible original and Sloth versions of Lorebook Manager.<br />
Independent library integration is supported by the compatible Sloth fork.

**[Memory Books (Sloth)](https://github.com/AmbasaS2/SillyTavern-MemoryBooks)**

Collect memories into two kinds of lorebooks, Nexus and Memory.<br />
Optimized for lazy people.

**How does it work with WorldInfo Info?**<br />
See whether lore saved by Memory Books actually entered the current RP request.

**[Four-extension integration guide](docs/four-extensions-guide.md)**

All integrations are **optional**. WorldInfo Info (Sloth) also works on its own!

<details>
<summary>Compatibility, language support and implementation notes</summary>

## 🌍 Interface Languages

The interface follows SillyTavern's language setting. English, Korean, Japanese, Simplified Chinese, Traditional Chinese, Spanish, and French UI strings are included, including navigation notices. Keyword-condition operators retain their original English labels in every locale; the Korean list token footer also keeps the original `Total` label. Unsupported UI languages fall back to English. Interface localization does not translate lorebook contents.

## 🔀 What’s new?

Compared with [aikohanasaki's WorldInfo Info v1.7.0](https://github.com/aikohanasaki/SillyTavern-WorldInfoInfo), this fork adds the following features.

**Entry selection**  
**Original**: Opens the entry in the lorebook editor.  
**Current version**: Opens a floating, read-only Markdown reader by default.

**Activation information**  
**Original**: Existing strategy icons and detailed keyword/recursion report.  
**Current version**: Keeps them and adds recorded activation reasons inside the reader.

**Translations**  
**Original**: Existing lorebook entry navigation.  
**Current version**: Reads saved Manager title translations in the list and supported title/body translations in the floating reader.

**List lifecycle**  
**Original**: Existing activated-entry list.  
**Current version**: Ignores non-visible generations; list membership requires verified insertion in the correlated pre-send request.

**Token estimate**  
**Original**: Not included in its settings.  
**Current version**: Optional lore-only footer plus Lore Insight (live, on-open estimates and separate diagnostics).

**Navigation**  
**Original**: Opens the native lorebook editor.  
**Current version**: Optional exact-entry navigation to the independent Lorebook Library.

**Controls and display**  
**Original**: Floating button, grouping, ordering, dragging and reset.  
**Current version**: Keeps grouping, ordering and dragging; adds mobile long-press settings, localized UI and viewport-safe themed panels. The menu's former reset action is now Lore Insight; `/wi-position-reset` remains.

This fork focuses on reading and inspecting lore directly during RP. The original keyword/recursion report and floating list remain central to this fork.

## 🪶 Scope and Performance

The omitted and unverified sections start collapsed; details are built only on expansion and are not included in verified token totals. Text Completion support uses correlated host request data (Kobold, Horde, Text Generation WebUI and NovelAI), exact native story-template fields, literal outlet substitutions, and unambiguous non-instruct depth/Author’s Note groups. Complex templates, unsupported macros, changed payloads and uncertain paths remain unverified; no additional AI calls or macro execution. Chat Completion also recognizes a complete uniquely retained native block wrapped by another extension in the same request message.

- **Activation tracking:** observes existing generation events, without a second lorebook activation scan.
- **Sticky:** reads existing in-memory metadata.
- **List:** defers closed-panel rendering; only confirmed request members are shown.
- **Translation:** resolves saved Manager titles before sorting and painting the visible list, reads each needed book once per open session, and looks up the selected book when its reader opens. No original-title flash, polling, or automatic AI translation; unchanged reopens reuse the existing rows.
- **Token count:** optional footer after the reply ends; Lore Insight counts only on open, including during streaming. Collapsed diagnostic sections are built on demand.

WorldInfo Info does not decide what lore should be activated or injected. The core activation rules, probability, budget, recursion, and prompt assembly remain SillyTavern's responsibility.

### Integration compatibility

**Compatibility:** The original optional Jev marker is available from WorldInfo Info .4 and STLO .1 in compatible builds. Shared metrics and verified-request evidence were introduced in WorldInfo Info 1.7.1-ambasa.13 and STLO 2.2.4-ambasa.6. Each extension works independently.

**Tested together (2026-11-30):** SillyTavern 1.19.1 / Chromium (desktop and 390px mobile width), WorldInfo Info 1.7.1-ambasa.22, STLO 2.2.4-ambasa.13, Lorebook Manager 1.4.85-ambasa.103. [Joint stability evidence and limits](https://github.com/AmbasaS2/lore-manager/blob/main/docs/sloth-suite-stability-20261130.md). The STLO and Manager version-only checkpoint commits follow the verified runtime fixes. The host tests use deterministic provider/vector fixtures, not live services; real-device Safari/Termux and cross-device atomic writes are not certified.

The independent Lorebook Library requires compatible Lorebook Manager v1.4.85-ambasa.65 or later. Manager translations support its 23 built-in lore languages and valid custom language identities; the Manager's saved translation is preferred over RT. No translation lookup is performed during generation.

See [development and verification notes](docs/lore-insight-v1.md) for release history, test scope, and rollback points.

</details>

---

<a id="-월드인포인포"></a>

### Debug logs

Click the **Debug logs** button at the bottom of the mini settings menu if something goes wrong.

It opens in a separate SillyTavern popup without expanding the settings panel.

Filter by level or refresh the list. Copy logs copies all records, even when a filter is active.

Up to 200 records are kept in memory and cleared on page reload. Chat text, prompts and API keys are not logged.

<a name="korean"></a>

# 📚 게으름뱅이 월드인포인포

## ⬇️ 월드인포인포 포크포크 설치하기

[GitHub 다운로드](https://github.com/AmbasaS2/SillyTavern-WorldInfoInfo)

```txt
https://github.com/AmbasaS2/SillyTavern-WorldInfoInfo
```

기존 월드인포인포와 같은 내부 식별자를 사용합니다.<br />기존 확장을 삭제한 후 설치해 주세요.<br />(두 확장을 동시에 실행하지 마세요!)

## 이 확장, 누가 쓰면 좋을까? ✍️(◔◡◔)

- 👀 이번 답변에 어떤 로어북의 어떤 항목이 <b>실제로 주입됐는지</b> 확인하고 싶은 사람
- 🔎 이 <b>로어가 왜 발동했는지</b>, 발동했는데 왜 빠졌는지 알고 싶은 사람
- 🧮 이번 답변에 들어간 로어의 토큰 합계와 전체 입력에서 차지하는 비중, 어느 책이 많이 들어갔는지 알고 싶은 사람
- 📌 Sticky의 남은 유지 횟수와 로어의 주입 위치 및 순서를 파악하고 싶은 사람
- 📖 채팅에서 벗어나거나 편집기를 열지 않고 발동한 로어를 바로 읽고 싶은 사람
- 🌐 로어북 매니저 원본과 게으름뱅이 포크, 로어북 번역기에 저장해 둔 번역문을 읽고 싶은 사람 (세 확장의 번역문만 연동 가능)

## ⚡ 간단 사용 설명

평소처럼 롤플을 하면 책 버튼에 주입이 확인된 로어 수가 표시됩니다.<br />책 버튼을 누른 뒤 궁금한 로어의 제목을 누르면 끝!

실제 발동 조건이 궁금하다면?<br />책 버튼을 우클릭(모바일은 꾹 누르기)한 뒤 <b>로어 인사이트 보기</b>를 선택하세요!

## 📖 사용 설명서

> 안내 이미지는 실제 UI 구조를 바탕으로 만든 예시 그림입니다. 로어북과 수치는 예시입니다.

### ① 채팅 보내고 책 버튼 누르기

평소처럼 채팅을 보내면 실리태번이 이번 답변에 사용할 로어를 불러옵니다.<br />실제 전송 직전 요청에 들어간 것으로 확인된 로어가 있으면 책 버튼에 숫자 배지가 나타납니다.<br />숫자는 이번 일반 롤플의 <b>주입 확인 로어 항목 수</b>입니다.

책 버튼을 누르면 주입이 확인된 로어의 목록이 열립니다.

<img src="assets/readme/final/ko/ko-medium-four-ui-activated-lore-mobile-wide.svg" width="560" alt="플로팅 책 버튼과 주입 로어 목록" />

<b>챗탑바를 쓴다면?</b><br />
책 버튼 설정에서 <b>책 버튼을 챗탑바에 표시</b>를 켜세요.<br />
책 버튼을 누르면 챗탑바 바로 아래에 목록이 펼쳐집니다.<br />
로어북과 대화 메시지, 작가 노트는 기존 주입 순서를 유지한 채 콜아웃으로 구분됩니다.<br />
토큰 합계 표시를 켰다면 계측이 끝난 값이 목록 상단에 표시됩니다.

<img src="assets/readme/final/ko/wii-docked-lore-mobile.svg" width="360" alt="챗탑바 로어 목록 모바일 예시" />

#### 목록에서 확인할 수 있는 것

- <b>로어북 이름과 항목 제목:</b> 어느 책의 어떤 항목이 어떤 순서로 불려 왔는지 확인
- <b>발동 방식 아이콘:</b><br />🔵 상시 활성화(Constant)<br />🟢 일반 키워드(Normal)<br />벡터화(Vectorized) 등의 저장된 활성화 방식<br />(+ 게으름뱅이 로어북 예산관리기(STLO 포크)를 함께 쓰면 Jev 발동 항목은 🔮로 표시)
- <b>Sticky 유지 횟수:</b><br />📌 3처럼 표시<br />해당 로어의 활성화가 앞으로 몇 메시지 동안 유지되는지 알 수 있음 (실제 주입까지 보장하지는 않음)
- <b>주입 로어 토큰 합계:</b><br />설정에서 켜 두면 답변이 끝난 뒤 목록을 열 때 주입 로어의 토큰 수를 추정합니다.<br />플로팅 목록에서는 하단에 표시합니다.<br />챗탑바 패널에서는 상단에 표시합니다.<br /><b>기본값: 꺼짐</b><br />전체 프롬프트가 아니라 주입이 확인된 로어만의 합계입니다.

> [!NOTE]
> **어느 답변을 기준으로 하나요?**
>
> 마지막 일반 롤플을 기준으로 표시합니다.<br />발동했어도 실제 전송 직전 Chat Completion 요청에 삽입된 것이 확인되어야 책 목록에 나옵니다.<br />아웃렛(Outlet)도 마찬가지입니다.<br />새로고침하거나 채팅방을 전환하면 다시 답변을 생성해야 합니다.<br />단, 저장된 키워드 보고서는 <code>/wi-report</code>로 확인할 수 있습니다.
>
> <b>발동 조건은 충족했는데 목록에 없다고요?</b><br /><i>로어 인사이트</i>에서 확인된 제외 이유와 주입 미확인 수를 확인해 보세요!

---

### ② 궁금한 로어 제목 누르기

항목 제목을 누르면 기본적으로 채팅 위에 읽기 전용 열람창이 열립니다.<br />로어 제목, 이번에 기록된 실제 발동 이유, 마크다운으로 렌더링된 본문(예쁘다는 뜻)을 확인할 수 있습니다.

열람창에서는 현재 저장된 로어의 전체 본문을 읽을 수 있습니다. STLO의 부분 주입 기능으로 본문 일부만 주입되었더라도 열람창에는 전체 본문이 표시됩니다.

열람창 헤더를 드래그하면 위치를 옮길 수 있고, 모바일과 PC의 위치를 각각 기억합니다.

<img src="assets/readme/final/ko/ko-medium-wii-reader-mobile-wide.svg" width="560" alt="로어 열람창" />

#### 🌐 이미 특정 확장을 통해 번역한 로어라면?

- <b>로어북 매니저 원본과 게으름뱅이 포크</b>의 저장된 제목과 본문 번역을 읽을 수 있습니다.
- <b>로어북 번역기</b>의 저장된 본문 번역도 지원합니다.
- 원문을 읽고 싶다면 책 버튼을 우클릭(모바일은 길게 누르기)한 후 <b>원문으로 보기</b>를 체크하세요.

저장된 번역을 읽는 기능이므로 새 번역 요청이나 추가 비용이 발생하지 않습니다.

원문이 변경되었거나 유효한 저장 번역이 없다면 원문을 표시합니다.<br />로어북 서가 연동 시에는 서가 자체의 번역 표시 설정을 따릅니다.

#### ‘이 로어의 발동 이유가 정확히 뭐지?’ (= 이 확장을 포크한 이유)

목록의 아이콘은 로어에 저장된 발동 방식을 나타냅니다.<br />열람창의 발동 이유는 이번 생성에서 기록된 <b>실제 원인</b>입니다.

예를 들어 벡터화로 설정한 로어가 이번에는 키워드가 일치해서 발동할 수도 있습니다.<br />목록의 아이콘과 열람창의 발동 이유가 다른 것은 이 때문입니다.

<b>🟢 키워드 일치 (Keyword match)</b><br />일치한 기본 키워드와 기록된 보조 조건을 표시합니다.

<b>🔵 상시 주입 (Always active)</b><br />항상 활성화되는 항목입니다.

<b>🔗 벡터 검색 (Vector search)</b><br />실제 벡터 검색 결과로 발동한 경우입니다.

<b>📌 Sticky 유지 (Sticky continuation)</b><br />앞서 활성화된 로어의 고정 활성화가 유지된 경우입니다.

<b>외부 활성화 (External activation)</b><br />다른 확장이나 기능에서 활성화한 경우입니다.

<b><code>@@activate</code></b><br />해당 지시로 활성화된 경우입니다.

<b>🔮 Jev</b><br />게으름뱅이 로어북 예산관리기(STLO 포크)에서 선택되어 실제 주입까지 확인된 항목입니다.

<b>확인 불가 (Unknown)</b><br />원인을 확인할 수 있는 기록이 부족한 경우입니다.

상시 활성화된 로어가 실제 요청에 아웃렛(Outlet)을 통해 들어온 것으로 확인되면 <b>🔵 상시 주입 + 아웃렛 경유</b>처럼 함께 표시합니다.<br />동일한 본문이 다른 위치에 있거나 본문이 변형되면 정확한 판별이 어려울 수 있습니다.

- 보조 키워드와 활성화 조건(NOT ANY / NOT ALL 같은 부정 조건 등)이 기록되면 함께 확인할 수 있습니다.<br />복수의 원인이 확인된 경우 함께 표시될 수 있어요.

---

### ③ 책 버튼의 설정 메뉴

🖥️ PC에서는 책 버튼을 <b>우클릭</b>,<br />📱 모바일에서는 <b>길게 누르기</b> 하면 설정 메뉴가 열립니다.<br />
메뉴 바깥을 누르면 닫힙니다.

<img src="assets/readme/final/ko/wii-docked-settings-mobile.svg" width="360" alt="챗탑바를 켠 책 버튼 설정 예시" />

- [ ] <b>로어북별로 묶기 (Group by lorebook):</b><br />활성 로어를 로어북별로 묶습니다.<br />기본값: 켜짐
- [ ] <b>주입 순서대로 표시 (Show in injection order):</b><br />주입 위치와 순서를 기준으로 정렬합니다.<br />끄면 제목순으로 표시합니다.<br />기본값: 켜짐
- [ ] <b>대화 메시지 위치 표시 (Show chat message positions):</b><br />로어 사이의 대화 메시지 위치를 표시합니다.<br />기본값: 켜짐
- [ ] <b>주입 로어 토큰 합계 표시 (Show injected lore token total):</b><br />답변 종료 후 목록을 열 때 로어 토큰의 근사값을 계산합니다.<br />기본값: 꺼짐
- [ ] <b>원문으로 보기 (View original text):</b><br />목록 제목과 기본 열람창의 제목과 본문을 원문으로 표시합니다.<br />기본값: 꺼짐
- [ ] <b>로어북 서가 연동 (Link Lorebook Library):</b><br />기본 플로팅 대신 호환 로어북 매니저 포크의 독립 서재에서 해당 항목을 엽니다.<br />기본값: 꺼짐
- [ ] <b>책 버튼을 챗탑바에 표시:</b><br />기존 책 버튼과 주입 확인 배지를 챗탑바로 옮깁니다.<br />챗탑바가 없으면 이 옵션은 나타나지 않습니다.<br />끄면 기존 플로팅 책 버튼과 목록으로 돌아갑니다.<br />호환 STLO의 챗탑바 바로가기는 사라집니다.<br />예산 및 Jev 통계는 STLO의 검색 결과에서 확인합니다.<br />기본값: 꺼짐
- [ ] <b>책 버튼 드래그 허용 (Allow dragging the book button):</b><br />플로팅 책 버튼을 원하는 위치로 이동할 수 있습니다.<br />챗탑바에 표시 중이면 이 옵션은 숨깁니다.<br />기본값: 꺼짐

- <b>로어 인사이트 보기 (View Lore Insight):</b><br />최근 롤플에서 확인된 주입 로어와 토큰 추정량, 확인된 미주입 항목과 주입 미확인 수 및 상세 목록을 보여 주는 별도 창입니다. (아래 ④ 참고!)

책 버튼 위치를 초기화하려면 채팅 입력창에 <code>/wi-position-reset</code>을 입력하세요.

> [!TIP]
> **주입 위치가 궁금하다면?**
>
> <b>로어북별 묶기 OFF</b><br /><b>주입 순서 ON / 대화 메시지 위치 표시 ON</b>
>
> 책 구분 없이 로어의 주입 위치와 대화 메시지 사이의 배치를 볼 수 있어요.<br />메시지 묶음은 <b>3개</b> 같은 숫자로 표시됩니다.<br />Author’s Note는 <b>작가 노트</b>로 표시해요.

<img src="assets/readme/final/ko/ko-medium-wii-message-count-mobile-wide.svg" width="560" alt="메시지 위치 표시 예시" />

---

### ④ ‘대체 뭐가 얼마나 들어갔지?’

책 버튼을 우클릭(모바일은 꾹 누르기)한 뒤 <b>로어 인사이트 보기</b>를 선택하세요!

실제 전송 직전 요청 확인이 끝나면 답변이 생성되는 중에도 열 수 있습니다.<br />창을 열면 토큰을 자동으로 추정해 줍니다.<br />별도 AI 호출은 없어요. (열지도 않은 창 때문에 매번 토큰을 계산하지 않습니다!)

<img src="assets/readme/final/ko/ko-medium-four-ui-lore-insight-mobile-wide.svg" width="560" alt="로어 인사이트" />

#### 뭘 확인할 수 있나요?

- <b>확인된 주입 로어:</b> 실제 삽입 확인 항목 수
- <b>확인된 로어 토큰 추정량:</b> 확인된 본문을 합쳐 계산한 토큰
- <b>전체 입력 대비 확인된 로어 비중:</b> 수집된 전체 입력 텍스트 중 확인된 로어의 대략적인 비중
- <b>로어북별 / 발동 방식별:</b> 각 책과 기록된 발동 원인이 차지하는 항목 수와 토큰
- <b>주입된 로어:</b> 펼치면 항목마다 발동 이유와 개별 토큰 추정량을 볼 수 있어요.

본문 전체를 한 번에 계산한 토큰과 개별 추정치를 더한 토큰은 다를 수 있습니다.

#### ‘아니, 이 로어는 왜 안 들어갔지?’

<img src="assets/readme/final/ko/ko-medium-wii-insight-details-mobile-wide.svg" width="560" alt="주입 근거와 제외 이유" />

> **주입된 로어**<br />실제 전송 직전 요청에 삽입된 것이 확인된 항목.

> **발동했지만 주입되지 않은 로어**<br />발동은 했는데 프리셋의 삽입 구역이 꺼져 있거나 입력 구성 중 제외된 것이 확인된 항목.

> **주입 여부 미확인**<br />삽입 경로나 근거가 부족한 경우 개수와 접힌 상세 목록을 표시합니다.<br /><b>미확인은 미주입이라는 뜻이 아니에요!</b>

> **발동하지 않은 로어**<br />이 확장은 발동한 항목의 실제 주입 확인에 집중합니다.<br />처음부터 발동하지 않은 항목은 개별 목록에 표시하지 않습니다.

밑줄이 있는 짧은 용어나 발동 아이콘을 눌러 보세요.<br />무슨 뜻인지 설명이 펼쳐집니다.<br />확인된 주입과 제외 항목의 기록된 근거를 확인할 수 있으며, 표시 한도와 기록 범위가 적용됩니다.

#### 🔮 게으름뱅이 STLO(로어북 예산 관리기)를 함께 쓰신다면?

게으름뱅이 로어북 예산관리기(STLO 포크)와 월드인포인포를 함께 사용하면 Jev 항목에서 해당 기록이 제공되는 경우 <b>후보 경로, 선택 점수, 예산 통과 여부</b>도 확인할 수 있어요.<br />Jev가 직접 반환한 선택 기록이며, AI가 이유를 새로 지어내는 기능은 아닙니다.

동일한 문자열과 토크나이저의 개별 계측을 공유하고, 실제 요청에서 확인한 주입 근거를 게으름뱅이 로어북 예산관리기(STLO 포크)의 보고서로 전달합니다.<br />두 확장을 따로 써도 기본 기능은 그대로예요.

#### 보험 약관 같은 케챱 고백

토큰은 실리태번에서 전송 직전 확인한 본문의 추정치입니다.<br />공급자가 실제로 청구하는 토큰 수는 아닙니다.<br />이후 변형되는 요청이나 확인 근거가 없는 요청 경로까지 보장하지는 않습니다.<br />숨겨진 로어를 볼 권한이 없는 경우 전체 비중은 계산하지 않습니다.<br />한도에 도달한 계측은 미계측으로 남습니다.<br />미계측은 0이 아닙니다.<br />창을 닫으면 추가 계산을 멈춥니다.<br />새 롤플을 시작하거나 채팅을 전환하거나 토크나이저를 변경할 때는 지난 계측이 섞이지 않도록 처리합니다...<br /><br />\^\^

---

### ⑤ 키워드와 재귀 발동 기록 확인하기 (어려우면 패스)

로어가 예상하지 못한 상황에서 발동한다면 답변 생성 후 채팅 입력창에 이 명령어를 입력해 보세요.

```txt
/wi-report
```

그럼 <b>로어 호출 키워드 보고서</b>가 열립니다.

#### 보고서에서 확인하는 것

- 키워드별로 기록된 발동 일치 횟수와 관련 로어 항목을 확인합니다.
- 주입이 확인된 로어의 재귀 회차별 기록, 항목, 키워드를 확인합니다.<br />재귀란 먼저 불러온 로어의 본문에 다른 로어의 키워드가 있어서 그 로어까지 연달아 발동하는 경우를 말해요.

### 기타 명령어 및 보고서 참고 사항

- <code>/wi-triggered</code>: 마지막으로 표시된 로어 목록을 JSON으로 반환합니다.
- <code>/wi-position-reset</code>: 책 버튼 위치를 초기화합니다.

일치 횟수는 대화에 단어가 등장한 횟수가 아니라 기록된 발동 일치 횟수입니다.<br />이 보고서는 주입이 확인된 로어의 키워드 및 재귀 기록을 모아 보여 줍니다.<br />확인된 제외 항목과 주입 미확인 수는 ④ 로어 인사이트를 확인하세요.

Jev는 키워드 빈도에 포함되지 않습니다.<br />숨김 로어북 표시 및 집계에는 권한과 숨김 규칙이 적용됩니다.

#### 로그 자동 정리 기능

- 정상 수집된 최신 보고서만 채팅에 최대 64KiB까지 저장
- 새 보고서를 확보하면 이전 상세 로그와 중복 기록 자동 정리
- 저장 상한 초과 시 현재 세션에서는 전체 보고서 열람 가능
- 수집이 불완전하면 이전 저장 기록 유지

별도 명령어는 필요 없습니다.

## 🧩 함께 쓰면 좋은 확장

**[게으름뱅이 로어북 예산 관리기 Lorebook Ordering (Sloth)](https://github.com/AmbasaS2/SillyTavern-LorebookOrdering#korean)** 🔮

각 로어북의 중요도 등을 설정해<b> 로어북 인풋 예산을 관리하는 확장</b>입니다.<br />Jev 기능을 사용하면<b> Jev가 직접 중요도를 판단해 주입</b>할 수도 있습니다.<br /><br /><b>월드인포인포와 어떤 호환?</b><br />예산 관리기 확장의 Jev 기능을 사용하면 실제 주입이 확인된 Jev 로어가 인포인포 목록에 🔮로 표시됩니다.<br />로어 인사이트에서 기록이 제공되는 경우 후보 경로, 선택 점수, 예산 통과 기록을 볼 수 있고, 주입 확인과 계측 결과도 STLO 보고서에 연동됩니다.

**[로어북 매니저: 게으름뱅이 Lorebook Manager (Sloth)](https://github.com/AmbasaS2/lore-manager#korean)**

로어북을<b> 별도의 플로팅 창을 통해</b> 가독성 좋게 읽고 관리할 수 있는 확장입니다.<br />모바일에서도 쉽게 로어 항목을 찾아낼 수 있습니다.

**월드인포인포와 어떤 호환?**<br />**인포인포 책 아이콘**을 우클릭(모바일은 꾹 누르기)한 뒤 설정에서 <b>로어북 서가 연동</b>을 켜면 주입이 확인된 로어를 눌렀을 때 로어북 매니저 포크의 독립 서재에서 해당 항목이 바로 열립니다.<br />로어북 이름과 항목 UID로 연결하며, 연동을 끄거나 사용할 수 없는 경우에는 인포인포의 기본 열람창이 열립니다.

저장된 번역문은 로어북 매니저 원본과 게으름뱅이 포크 모두 열람할 수 있습니다.<br />독립 서재 연동은 게으름뱅이 포크에서만 지원합니다.

**[게으름뱅이 메모리북 Memory Books (Sloth)](https://github.com/AmbasaS2/SillyTavern-MemoryBooks#korean)**

넥서스와 메모리, <b>두 가지 로어북으로 나눠 기억을 수집하는 확장</b>입니다.<br />게으른 사람에게 최적화되어 있습니다.

<b>월드인포인포와 어떤 호환?</b><br />메모리북으로 저장한 로어가 이번 RP에 실제로 들어갔는지 확인하기 좋습니다.

**[게으름뱅이 기억 확장 프로그램 4종 연동 사용설명서](docs/four-extensions-guide.md#한국어-안내)**

다만 모든 연동은 <b>선택 사항</b>이며, 게으름뱅이 월드인포인포는 단독으로도 사용할 수 있습니다!

---

#### 📋 원작 및 라이선스

[원작 저장소](https://github.com/LenAnderson/SillyTavern-WorldInfoInfo) / [기반 포크 저장소](https://github.com/aikohanasaki/SillyTavern-WorldInfoInfo) / [AGPL-3.0 라이선스](https://github.com/AmbasaS2/SillyTavern-WorldInfoInfo/blob/master/LICENSE)

Copyright © 2026 AmbasaS2<br />Licensed under the GNU Affero General Public License v3.0.

---

<details>
<summary>호환 버전, UI 언어 및 검증 참고 사항</summary>

실리태번의 UI 언어를 따라 영어, 한국어, 일본어, 중국어 간체와 번체, 스페인어, 프랑스어로 표시합니다. 그 외 UI 언어는 영어로 표시합니다. AND ANY, AND ALL, NOT ANY, NOT ALL은 영어 표기를 유지하며 한국어 목록의 토큰 합계는 `Total`로 표시합니다. 로어북 본문 자체를 자동 번역하지 않습니다.

공유 계측 및 주입 확인 근거 연동은 월드인포인포 1.7.1-ambasa.13 이상과 STLO 2.2.4-ambasa.6 이상의 호환 조합에서 지원합니다. 독립 서가는 호환 로어북 매니저 1.4.85-ambasa.65 이상을 사용하세요. 저장 번역은 매니저의 기본 로어 언어 23종과 유효한 사용자 지정 언어를 지원합니다.

**함께 검증한 버전 (2026-11-30):** 실리태번 1.19.1 / Chromium (PC 및 모바일 폭 390px), 월드인포인포 1.7.1-ambasa.22, STLO 2.2.4-ambasa.13, 로어북 매니저 1.4.85-ambasa.103. [통합 안정성 검증과 한계](https://github.com/AmbasaS2/lore-manager/blob/main/docs/sloth-suite-stability-20261130.md)를 참고하세요. STLO와 매니저의 버전 표기 갱신은 검증한 기능 수정 이후에 이루어졌습니다. 모의 AI 및 벡터 응답을 사용한 검증이며 실제 Safari/Termux, 기기 간 동시 저장은 보장하지 않습니다.

실제 요청 삽입 확인, 로어 인사이트, STLO 통계 연동의 기존 세부 범위와 검증 이력은 [개발 기록](docs/lore-insight-v1.md)을 참고하세요.

</details>

---

## 🙏 Credits and License

- **Original extension:** [LenAnderson/SillyTavern-WorldInfoInfo](https://github.com/LenAnderson/SillyTavern-WorldInfoInfo)
- **Direct upstream fork:** [aikohanasaki/SillyTavern-WorldInfoInfo](https://github.com/aikohanasaki/SillyTavern-WorldInfoInfo): including the floating button movement, click-to-open navigation, and `/wi-report`.
- **This fork:** reading-oriented additions and optional integrations.

This project retains the GNU Affero General Public License v3.0. See [LICENSE](./LICENSE).


For release history, verified host-test scope, limitations and rollback points, see [Lore Insight development and verification notes](docs/lore-insight-v1.md).

### 디버그 로그

미니 설정 메뉴 맨 아래에 있는 **디버그 로그** 버튼을 눌러주세요.

설정창 안에서 펼쳐지지 않고 실리태번의 별도 팝업으로 열립니다.

일반, 경고, 오류 중 필요한 기록을 골라 보세요.<br />
새로고침으로 최신 기록을 확인하고, 로그 복사로 전체 기록을 공유할 수 있습니다.

최대 200건만 페이지 메모리에 남으며 새로고침하면 사라집니다.<br />
대화 원문, 프롬프트, API 키는 기록하지 않습니다.

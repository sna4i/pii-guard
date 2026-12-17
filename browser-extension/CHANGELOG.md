# Changelog

## 1.7.7 — ページから守る作りの強化と、姓名の検出の修正 (2026-12-17)

権限は 1.7.5 と同じ (1.5.2 から変わっていない)。対応する Chrome は 111 以降。
1.7.6 はストアに出していない。ストアで 1.7.5 から更新した場合は、1.7.6 の変更も入る。

### 拡張機能の内部を、ページから守る作りを強めた
- 拡張機能の部品の読み込み方と、部品どうしの受け渡し方を見直した
- 拡張機能のファイルのうち、ページから読めるものを、保護入力欄に要るものだけに減らした

### 姓名の検出
- 姓のあとに空白を挟んで続く「資料」「電話」「経理部」のような語は、名前とみなさずに残す (1.7.6 では伏せていた)
- 「山田 太郎様」「田中 太郎部長」のように敬称や肩書きが付いても、それは残し、同じ人には同じ番号を付ける
- 「中村 さくらさん」のように、ひらがなの名に敬称が続くときも、名まで伏せる

## 1.7.6 — 姓名の空白の扱いの修正 (2026-12-17)

権限は 1.7.5 と同じ (1.5.2 から変わっていない)。

### 姓名の間に空白があると名が残る不具合の修正
- 「山田 太郎」のように、姓と名の間に半角・全角の空白があると、姓だけが伏せられて名が残っていた
- 姓名を一つの範囲として扱う。役職や会社名の一部は、これまでどおり姓名に含めない

## 1.7.5 — セキュリティ、保護入力欄、確認画面の修正 (2026-12-17)

権限は 1.7.4 と同じ (1.5.2 から変わっていない)。

### ページからの操作・送信形式・検出の境界の修正
- ページのスクリプトが設定や検出結果を偽装したり、確認画面を操作したりして、マスクを省略できることがあった。
  設定と検出結果は専用の通信路に移し、確認 API と合成イベントを保護した
- 下書きの一時的な記憶が、ページや同じサイトの別タブから読めることがあった。記憶の受け渡しを専用の通信路にした
- `Request` オブジェクトの JSON と、Gemini の `f.req` の中の文字列が、マスクされずに送られることがあった
- 「常に伏せる語」同士が交差すると一部が残ることがあった。また、機密の警告だけの文章を確認なしで送れた
- ローカル LLM の接続先をリダイレクトで別のホストへ変えられることがあった。リダイレクトを拒否する
- Base64 やゼロ幅文字を使った表記の検出、古い検出値の期限、異常な gateway 応答の扱いを修正した
- 保護入力欄や通信部品がページから削除・複製されたときの復帰を修正した

### 対象サイトのトグルの配置の修正
- Claude・Gemini・Manus の入力欄でも、オン/オフのアイコンを枠の外ではなく、入力欄の下の操作ボタン列の内側に置く。
  操作列が無い新規会話でも、枠の外へ出さずに入力欄の右内側へ置く

### 長い文を書いたときや入力欄を広げたとき、保護入力欄が小さいままになる不具合の修正
- ChatGPT の入力欄を「拡大表示」で広げても、保護入力欄は広げる前の高さのままで、下が空いていた。
  ログインしていない ChatGPT では、何行書いても 1 行半ほどしか見えないことがあった
- 一度低い高さに収めると、その高さを上限として使い続けていた。下書きに要る高さから毎回決め直し、
  場所が空けばそこまで伸びる。広げた入力欄を戻すと、元の高さに戻る
- 文を減らして 1 行に収まるようになったら、全部消さなくても 1 行の入力欄に戻る

### 「機密の可能性がある記述」が多いと、マスクする項目の一覧が見えなくなる不具合の修正
- 記述の枠が件数のぶんだけ伸び、その下の一覧が 1 行分ほどに潰れていた
- 枠の高さを画面の 16% ほどまでにした。件数と説明はいつも見え、記述は枠の中でスクロールして読む。
  隠れている記述があるあいだは、見出しの右に「↓ 続きあり」と出る
- 一覧には分類が 3 つ前後見える高さを必ず残す。高さが足りないときはプレビューが先に縮み、
  それでも足りない低い画面では全体がスクロールする。確定とキャンセルのボタンはいつも見えている

## 1.7.4 — 保護入力欄の Enter で送れなくなる不具合の修正 (2026-12-14)

権限は 1.7.3 と同じ (1.5.2 から変わっていない)。

### Enter で送れなくなることがある不具合の修正
- ChatGPT の保護入力欄で、1 通目のあとから Enter を押しても送れず、何も表示されないことがあった。
  送信ボタンでは送れた
- Enter が日本語の変換の確定かどうかを、キーの番号 (229) と、変換の始まりから数えた印で見分けていた。
  Windows で IME の状態が崩れると、変換していないのに Enter が 229 で届いたり、変換の終わりが届かずに
  印が残ったりして、すべての Enter を確定とみなしていた
- 確定かどうかは、ブラウザが変換中と知らせているときと、変換が終わった直後 (50 ms 以内) の Enter だけで
  決める。それ以外の Enter は送る。Shift + Enter は今までどおり改行

## 1.7.3 — 入力欄の日本語入力の修正、モデル選択のパネルの修正、そのほかの整備 (2026-12-12)

権限は 1.7.1 と同じ (1.5.2 から変わっていない)。

### 日本語入力 (IME) が効かなくなることがある不具合の修正
- 新しい会話を送ったあと、クリックせずに続けて打つと、日本語の変換ができなくなることがあった。
  送信で ChatGPT が入力欄を作り直したとき、保護入力欄へ同じ処理の中でフォーカスを移していたが、
  ChatGPT の入力欄を一度も経ていなかった。Windows の IME は、フォーカスされた編集欄の言語で
  変換の型を決めるため、直に iframe に移すと型が決まらず変換できなくなる
- フォーカスがページの外から飛んでくるときは、同じ処理の中で ChatGPT の入力欄を一度経てから
  保護入力欄へ移す。既に保護入力欄にあるときは、余計な付け替えをしない

### 入力欄のすぐ上に開くパネルが隠れる不具合の修正
- 入力欄の右下の「思考量」を押すと開くモデルのパネルが、保護入力欄の面に覆われて下半分が見えず、
  選択肢を押せなかった。このパネルはページの普通の層に開くため、1.7.2 の「手前の表示だけ数える」
  判定では覆われたとみなされなかった
- 入力欄に重なるパネル (ポップオーバー、ダイアログ、メニュー) も覆いとして数え、重なっている間は
  保護入力欄を隠す。入力欄に重ならないパネルでは今までどおり隠れない

### 設定画面
- 除外リストの JSON のテンプレートを「テンプレートを保存」で保存できるようにした。
  `_説明` と `_例` の行と、空の `maskAllowlist` が入っている。`_` で始まる行は読むときに無視する
- 言語モデルの候補の先頭に、CPU でも動く超軽量のモデル (qwen2.5:0.5b、qwen3:0.6b、gemma3:1b) を
  「超軽量」と添えて置いた
- 見つけられるのはすべての個人情報ではないことを、設定画面・ポップアップ・ストアの掲載文・README に書いた
- 保存済みの色 (chatTint) を、どちらの削除ボタンでも消せないことを書き直した (1.7.2 の文の誤り)

## 1.7.2 — 保護入力欄の貼り付けと覆いの判定の修正、設定で色を選ぶ機能の廃止 (2026-12-03)

権限は 1.7.1 と同じ (1.5.1 から変わっていない)。検出の model は 1.7.1 と同じものを使い、同梱はしません (オプションを ON にしたとき 1 回のみの取得)。

### 保護入力欄に貼った文字が入らない不具合の修正
- 保護入力欄に文字を貼っても入らないことがあった。貼り付けはファイルがあるときだけ拡張機能が受けて、
  それ以外はブラウザの既定の貼り付けに任せていた。既定の貼り付けは、貼り付け先の位置がページ側の
  編集できない要素の上にあるあいだは何にも入らない
- 文字だけの貼付けと、文字とファイルを一緒に貼ったときは、貼り付け先の位置にはっきり書き込み、
  入力イベントを走らせる。ファイルだけのときは今までどおり添付する。既定の貼り付けには頼らない

### ほかの表示が保護入力欄を覆う判定の修正
- ChatGPT のほかの表示 (検索のパネルなど) が開いているあいだ、保護入力欄が消えて Enter も貼り付けも
  効かなくなり、失敗したときの知らせも一緒に隠れていた。判定は「保護入力欄の位置の点に、入力欄の外の
  表示が載ったか」を見ていたが、保護入力欄はページ側でいちばん手前にあるので、うしろに隠れた表示でも
  透明度 0 の表示でも「覆われた」になり、そのあいだはクリックも Enter も貼り付けも届かなかった
- 覆していると数えるのは次だけにした
  - 保護入力欄より手前にある表示 (画面でいちばん上の層に乗る表示、または保護入力欄に勝つ階層の板)
  - 保護入力欄の下で利用者がいま操作中の表示 (利用者の操作がその表示の中にあり、かつ ChatGPT の
    入力欄も含む箱でないもの)
- 保護入力欄よりうしろにある表示、見えない表示、クリックの通らない表示では保護入力欄は隠れない。
  利用者が操作中の表示の上には、今までどおり出ない
- ほかの表示が保護入力欄を覆ったとき (覆われた・覆いが取れた) と、その表示の説明 (タグ名、
  ポップオーバーか、役割か、モーダルか) を動作ログに残す。ページの文字は入れない

### 廃止: オンのときの背景色

- 設定画面で色を選ぶ欄をなくしました。オンの間にチャットの背景を薄く色付ける機能をやめました。
- 保存済みの色 (chatTint) は新しい版では読みません。値は自動で消さないまま残ります。設定画面の「全削除」も「すべて消す」もこの値は消さないので、残っていても働きは変わりません。
- 暗い表示への切り替えと、入力欄のまわりの色 (アイコンの縁取り、保護入力欄の面の色) はそのまま動きます。これらは設定で選ぶ色とは別の働きです。

## 1.7.1 — ChatGPT 対応の修正 (保護入力欄)、入力欄のアイコンの修正、動作ログの追加 (2026-12-01)

権限は 1.7.0 と同じ (1.5.1 から変わっていない)。

### 入力欄のアイコンが押せない不具合の修正
- ChatGPT でファイル (PDF、PowerPoint など) を開いている間、入力欄のアイコンを押しても
  切り替わらなかった。ChatGPT がファイルのパネルの部品をトップレイヤー (ポップオーバー) に出すと、
  その透明な膜をクリックジャッキング対策が「アイコンが覆われている」と判定していた。
  アイコンと保存の確認もトップレイヤーに出し、ページがあとから別の要素を出したらその上に戻る。
  ページが入力欄の上を覆う表示 (モーダル、全画面、アイコンに重なる要素) の上には出ない
- クリックジャッキングへの対策はそのまま。アイコンに重なる偽の見た目の下では、今までどおり受け付けない
- クリックを受け付けなかったときは、アイコンの吹き出しで理由を知らせる

### 入力欄のアイコンの置き場所の修正
- Gemini で、入力欄のアイコンがモード選択のボタンの上に重なっていた。アイコンは入力欄を囲む箱を基準に置くが、
  Gemini ではその箱が入力欄の 9 階層上にあり、8 階層までしか探していなかったので、入力欄そのものを基準にしていた。
  箱を 12 階層まで探す
- ChatGPT で、入力欄のアイコンがマイクの左に並ばず、入力欄の中ほどに浮いていた (2026-11-19 に確かめた
  ChatGPT の画面の変更から)。マイクのアイコン画像の名前が `#microphone` から `#codex-icon-microphone-light-16` に
  変わっていた。名前に `microphone` を含むかで見分ける

### ChatGPT の保護入力欄の修正
- 暗い表示で、入力欄の背景が白くなっていた。ChatGPT の入力欄の箱の色 (半透明なら下の色と重ねた色) に合わせる
- 複数行を書くと、入力欄の中で縦にスクロールしないといけなかった。書いた行数に合わせて、
  ChatGPT の入力欄の箱ごと伸びる。画面の高さの 4 割か、ChatGPT の入力欄の上限を超えたら、中でスクロールする
- マスキングがオフのとき、個人情報を書いてもアイコンが黄色にならなかった。ほかのサイトと同じく、
  黄色にして内訳を出す。「マスキングする」で下書きを伏せ字にする (Ctrl+Z で戻せる)。
  保護入力欄の外に出すのは件数と種類だけで、文章や値は出さない
- 除外リストに入れた値も伏せて送っていた。除外リストの値は伏せず、オフの警告にも数えない
- ログイン後の ChatGPT で、先頭の近くに改行がある複数行の下書きを Enter で送れなかった (1.7.0 から)。
  「送信できなかった」と出て止まっていた。送れなかったときは、理由を動作ログに残す
- 「ML 検出を有効化」がオンだと、モデルの取得や読み込みが終わるまで Enter を押しても送れず、
  何も表示されなかった (1.7.0 から)。ML の判定を待つのは 8 秒までにし、過ぎたら辞書と正規表現だけで
  伏せて送り、そのことを入力欄の下と動作ログに出す。待っている間は「確認中…」と出す。
  対応サイトを開いた時点でモデルを読み込んでおく
- ChatGPT が前の回答を作っている途中に送ると、送られないのに保護入力欄の下書きが消えていた (1.7.0 から)。
  回答の途中は送らずに下書きを残して知らせる。停止のボタンは押さない。送ったあとは ChatGPT が
  受け付けたことを確かめ、受け付けなかったら下書きを残し、理由を動作ログに残す
- ChatGPT で、1 通目のあと 2 通目から送れないことがあった (1.7.0 から)。
  送信ボタンがまだ押せない間は押さず、押せるようになってから押す
- ChatGPT の保護入力欄に、画像やファイルを Ctrl+V で貼って添付できるようにした。＋ ボタンやドラッグと同じく、
  マスキングがオンならテキストのファイルは伏せて添付する。貼ったファイルの中身は、伏せる前にページの
  スクリプトから見える所を通さない
- マスキングがオンのとき、伏せられないファイル (画像・PDF など) は、＋ ボタン・ドラッグ・貼り付けのどれでも、
  添付する前にブラウザの確認を出す。選んだときだけ伏せずに添付し、アイコンで「マスクしていない添付」を知らせる。
  選ばなければ今までどおり止める (1.7.0 は聞かずに止めていた)
- マスクしていない添付と止めた添付の、アイコンの黄色の警告は 6 秒で消えていた。送るまで (ChatGPT)、
  会話を移るまで、またはアイコンの内訳で「確認した」を押すまで出し続ける。アイコンを押したときの内訳は、
  警告の種類 (オフの下書き / マスクしていない添付 / 止めた添付 / マスキング済み) に合わせ、添付のときは
  ファイル名を出す (以前はどの警告でもオフの下書きの内訳が出ていた)
- 拡張機能を読み込み直す・更新する・オフにすると、開いたままの ChatGPT のタブで送れなくなり、何も案内が
  出なかった。拡張機能との連絡が切れたら、入力欄の上で「このタブを読み込み直してね」と知らせ、
  「読み込み直す」ボタンを出す。保護されないまま送らないよう、送信は止めたままにする。入力欄のアイコンも
  黄色になり、押すと同じことを知らせる (1.7.0 から 1.7.1 への更新では、開いているタブを読み込み直してください)
- ChatGPT の検索の画面などを開くと、保護入力欄がその上に重なり、重なった所をクリックすると保護入力欄が
  受けていた (画面で日本語を打っていると変換も切れた)。ChatGPT の入力欄がほかの表示に覆われている間は、
  保護入力欄を出さない
- ChatGPT が自分の入力欄にフォーカスを移したとき、保護入力欄に戻るまでの間に打った文字が ChatGPT の入力欄に
  入ることがあった (日本語の変換も切れた)。その場で保護入力欄に戻す
- 新しい会話を送ると、そのあと打った文字が、保護入力欄の下に隠れた ChatGPT の入力欄に入り、タブを読み込み直すまで
  打てないように見えていた (ChatGPT が入力欄を作り直してフォーカスするため)。作り直された入力欄にフォーカスが
  来たら、その場で保護入力欄に戻す
- 保護入力欄で日本語を打っていると、IME が時々無効になることがあった。拡張機能の内部の連絡をつなぎ直すたびに
  (30 秒おきくらい)、文の欄の見た目を付け直し、フォーカスを呼び直していた。つなぎ直しでは文の欄に触らない
- ChatGPT が回答の中に、その場で直せる文章の欄 (メールの下書きなど) を出すと、保護入力欄がその上に移って重なり、
  文章の欄が空に見えていた。文章の欄を直せず、保護入力欄から送ると、送れずに文章の欄の中身を消していた。
  ChatGPT の入力欄からは保護入力欄が外れ、そこに直接打った文はマスクされずに送られうる状態だった。
  保護入力欄は ChatGPT の送信の入力欄にだけ重ね、会話の中の編集欄とボタンには触らない
  (送信ボタンを探すときも、会話の中のボタンは押さない)
- 送っている間 (送信ボタンを押してから ChatGPT が受け付けるまで) に続けて打った文が、送り終えたときに消えていた
  (1.7.0 から)。送った文だけを除き、続けて打った文は残す
- ChatGPT で 30 秒ほど操作しないでいたあと (回答を読んでいる間など)、保護入力欄から送ると「送信できなかった」と出て、
  タブを読み込み直すまで送れなかった (1.7.0 から)。拡張機能の Service Worker が止まると、保護入力欄と
  ChatGPT 側の部品をつなぐ連絡路が切れたままになっていた。切れたら自動でつなぎ直し、つなぎ直している途中の送信は
  つながるのを待ってから送る。入力欄の高さの追従やオフの警告も止まらない
- ChatGPT の入力欄が 1 行の並び (＋ とボタンが同じ行) のとき、保護入力欄にスクロールバーが出て、
  下に出す案内や確認が切れていた。1 行に収まらない文や案内があると、ChatGPT に直接打ったときと同じく、
  ChatGPT の入力欄そのものが 2 段の並び (文の行とボタンの行) に替わって伸びる。ChatGPT の入力欄に文字は入れない。
  並びが替わらないとき (ChatGPT の作りが変わったときなど) だけ、保護入力欄を入力欄の行から上に伸ばし、
  案内と確認は文の上に出す (そのことを動作ログに残す)

### Claude と Gemini の送信の修正
- Claude と Gemini で、確認の画面で伏せないと決めた項目や、除外リストの値が本文に残ると、Claude は送れず、
  Gemini は外した値まで伏せ字になって壊れた本文が送られていた (1.7.0 から)。伏せないと決めた値は、
  本文にそのまま残して送る。本文の外に残った値は、今までどおり伏せる。伏せられない形 (本文と同じ番号の
  欄が繰り返され、確認に出ていない方に値が残っているときなど) なら、送信を止める

### ポップアップと設定画面の表示の修正
- ポップアップに開発用のメモの文が表示されていたのを消した。設定画面の「ローカル LLM 連携」の見出しの「v0.5.0 dev」を「v1.2.0」に直した

### ストアの説明文
- 対応サービスの名前と同じ語の繰り返しを、審査の決まり (サービス名は 1 回ずつ、同じ語は 5 回未満) に収めた。
  変更点に、確認で外した項目を本文に残しても送れるようにしたことを足した

### 同梱の部品のライセンス
- 同梱している Transformers.js と ONNX Runtime Web の告知 (`THIRD_PARTY_NOTICES.txt`) と、
  ONNX Runtime の MIT License の本文 (`vendor/transformers/LICENSE-onnxruntime`) を加えた

### 動作ログ
- 拡張機能はブラウザのコンソールに何も書かない。以前は動作の確認用に、送信の内容の先頭や、
  接続用の値を含む URL をコンソールに出していた
- サイトが閉じた WebSocket に送ろうとしたとき、ブラウザの「WebSocket is already in CLOSING or CLOSED state.」が
  拡張機能のエラーに見えていた (持ち出しの確認のために送信を包んでいるため)。閉じた接続への送信は拡張機能の側で
  黙って捨て、このメッセージを出さない (どちらにしても何も送られない)
- 代わりに、設定画面に「ログ」タブを置いた。伏せ字にした、通信を止めた、クリックを受け付けなかった、
  設定を変えた、などを 14 日分だけ端末内に残し、古いものは自動で消す。記録するのは日時、種類、件数、
  理由、ホスト名だけで、入力した文章や検出した値は入らない。コピーとすべて消すができる

## 1.7.0 — 送信前の文章の隔離、添付ファイルの処理、ほかの通信への備え (2026-10-19)

1.6.0 は公開せず、この版にまとめた (公開中の 1.5.1 からの更新)。権限は 1.5.1 から変えていない。

### 送信前の文章の隔離 (ChatGPT)
- 入力欄の上に拡張機能の入力欄 (拡張機能のページの iframe) を重ねる。書きかけの文章は
  ページから読めず、入力中に送られる下書き (`prepare`) にも載らない。送信の操作をしたときだけ、
  マスキング済み (オフなら元) の本文をページの入力欄に入れて送信させる
- マスキングに失敗したら送らず、下書きを残す。個人情報があれば送信前に確認を出す
- 除外リスト・常に伏せる語は iframe が直接読み、ページには渡さない

### 送信のマスキングの修正 (Claude / Gemini)
- Claude の送信が protobuf の RPC (`ConversationService/PerformAction`) に、Gemini の送信が
  WebChannel (`processSession`) に変わっていて、JSON だけを見ていた従来の処理では
  **マスキングされずに送られていた**。どちらも本文を取り出してマスキングし、確認用の
  サイドバーもこれまでどおり使えるようにした。Claude の本文に入る添付の中身とファイル名も
  マスキングする

### ほかの通信への備え (全サービス)
- 書いた・貼り付けた文字から検出した個人情報が、送信以外の通信 (アクセス解析など) に
  含まれていたら、伏せ字にするか止める。外部の宛先は文章の一部 (16 文字以上) を含むだけで止める。
  サービスが送信の形を変えても、素通しではなく止める側に倒れる
- 検出した値は `chrome.storage.session` (メモリ) にサイトごとに 30 分置き、読み直し後の送り直しも止める

### 添付ファイル (全サービス)
- ファイル選択・ドラッグ&ドロップ・ファイルの貼り付けで、テキストの中身とファイル名を
  マスキングした内容に差し替えてから渡す。Shift_JIS と UTF-16 のテキストも読む
- マスキングできないもの (画像・PDF など) は、マスキングがオンの間は止めてアイコンで知らせる

### アイコン
- 拡張機能のアイコンとストアのアイコンを、新しいデザイン (2 色の盾と人) に変えた。元画像は
  `assets/brand/pii-guard-icon-source.png`、各サイズは `browser-extension/scripts/build-icons.py` で作る
  (黒い背景を透明にし、128px はストアの決まりどおり 96px の絵 + 16px の余白)。32px を追加した
- 入力欄のそばのアイコン (ピル) も同じ図柄の SVG にした。オフは灰色に斜線、警告は黄色のまま

### そのほか
- 数字を 1 桁ずつ空白で区切った電話番号・カード番号・マイナンバーなども検出する
- 除外リスト・常に伏せる語を、すべてのサイトでページ側 (MAIN world) に渡さない。ページ側の
  マスキングは拡張機能側のエンジンに頼む

## 1.6.0 (公開せず 1.7.0 に統合) — 入力欄のオン/オフアイコン、オフ時の警告マーク、オン時の背景色 (2026-10-13)

### 改訂: マイクの左への配置、黄色の警告、チャット後の画面 (2026-10-13)

利用者の指摘: 一回チャットした後の画面で、入力欄の上に浮かせたスイッチが、入力欄の
上の注意書き「ChatGPT は間違えることがあります…」にかぶっていた。

- **置き場所**: ChatGPT の下の段の、音声入力 (マイク) の左に移した。マイクはアイコン画像の
  名前 (`#microphone`) で見分ける。読み上げ用の名前は表示の言語で変わるので使わない。
  マイクが無ければモデル選択の右、それも無ければ「+」の右
- **警告**: チップをやめ、アイコンを黄色にする。黄色のアイコンを押すと内訳と「オンにする」
  「マスキングする」「閉じる」を出し、オン/オフは変えない。黄色でなければ押すたびに
  オン/オフ。件数はツールチップと読み上げで示す。場所取りの幅は変わらない
- **浮かせる位置**: 入力欄の箱の右の外側に置き、縦は箱の中央にそろえる。右に余白が無い
  ときだけ箱の右上の上。箱の上には注意書きなどのページの文字があることが多いため

確認: チャットした後の画面を再現したモックで、下の段に置いたアイコンも浮かせたアイコンも
注意書きに重ならないことを確かめた (`e2e-composer-toggle.mjs` の T-20)。実際のログインなしの
ChatGPT でも、浮かせたアイコンが箱の右の外側に出ることを確かめた。

### 追加: 入力欄の下の段に置くアイコンと、オン時の背景色 (2026-10-13)

- **アイコンだけの表示**: 「PII Guard」の文字とスイッチをやめ、PII Guard のアイコン
  (盾、「*」、青い錠前) だけにした。押すたびにオン/オフが切り替わり、オフは灰色に斜線。
  アイコンは SVG で描くので、サイトの CSP で画像が止められても表示できる
- **ChatGPT の下の段に置く**: ログイン後の画面では、入力欄の下の段の「+」の直後に
  中身の無い場所取りの要素 (`span[data-pii-guard="dock"]`) だけを入れ、アイコン本体は
  これまでどおりサイトから触れない閉じた Shadow DOM に置いて、その位置に重ねる。
  大きさは「+」に合わせる。React の再描画で場所取りが消えたら入れ直す。場所取りが
  「+」の隣から動かされたら浮かせる位置に戻す
- **ログインなしの ChatGPT とほかのサービス**: 入力欄を囲む箱の右上に浮かせる。
  ログインなしの ChatGPT は入力欄の段が列の幅を決め打ちした CSS Grid で隙間が無いことを、
  実サイトで確かめた (`tests/integration/verify-chatgpt-loggedout.mjs`)
- **動いた直後のクリックを受け付けない**: アイコンの位置が変わってから 0.5 秒は、
  アイコンと警告へのクリックを無視する。サイトが場所取りを動かして、別のボタンを
  押すつもりのクリックを受けさせるのを防ぐ
- **オンのときの背景色**: 設定画面に色見本のパレット (「なし」と 8 色、任意の色) を
  置いた。オンの間、チャットの部分の背景を塗っている要素 (ページの基本の背景色と同じ色の
  大きな要素) を探して、選んだ色を混ぜる。明るい表示は 15%、暗い表示は 25%。入力欄の箱、
  吹き出し、サイドバーは変えない。テーマの切り替えと画面の遷移で塗り直す。色の計算は
  `tint.js` (content script と設定画面で共用)。保存キーは `chatTint`
- **吹き出しの幅**: 警告の内訳の吹き出しを中身の幅に合わせ、ボタンの文字が折り返さないようにした

確認: `tests/engine/tint.test.mjs` (色の計算)、`tests/integration/e2e-composer-toggle.mjs`
(ログイン後の下の段を再現したモックで、場所取り、大きさ、再挿入、警告のチップ、
動いた直後のクリック、背景色の明暗とオン/オフ、設定画面のパレット)、
`tests/integration/verify-chatgpt-loggedout.mjs` (実際のログインなしの ChatGPT)。

### 入力欄のオン/オフと、オフ時の警告マーク (2026-10-11)

対応サービスのチャット入力欄の右上に、PII Guard の小さなスイッチを置いた
(`composer-toggle.js`、content script)。ホストページの DOM には要素を挿入せず、
`<html>` 直下の閉じた Shadow DOM ホストを入力欄の矩形に追従させる。スイッチはポップアップの
「マスキングを有効化」と同じ設定 (`enabled`) を切り替え、どちらで変えても
開いている全タブに即時反映する。

- **オフのとき**: 送信はこれまでどおり変更しない。入力が止まって 400ms 後に
  入力欄の文章を端末内の正規表現と辞書だけで調べ、個人情報や機密文の可能性が
  あれば警告マークと件数を出す。除外リストの値は数えない
- **警告の「オンにする」「マスキングする」**: その場で入力中の文章を対象に
  サイドバーを開き (`review-draft` メッセージ → `NS.reviewDraft`、送信時と同じ検出)、
  確定した内容を入力欄に書き戻す。「オンにする」は設定もオンにし、「マスキングする」はオフのままにする。
  書き戻せなかったときは入力欄を変えず、その旨を表示する
- **オンのとき**: 入力欄は読まない。送信時のサイドバーがすべて見せる
- 入力欄の特定は、サービスごとのヒントと、画面下半分で最大の入力欄という汎用の
  判定の 2 段階。見つからないページでは何も表示しない
- 設定の配信に `enabled` を加えた。サイドバーは `draft: true` で送信を示す文言を変える

### 設計: オン/オフはサイトのスクリプトから変えられない

ピルは content script (isolated world) として動き、`enabled` を chrome.storage に
直接書く。Shadow DOM は閉じていて、ページのスクリプトは中の要素を取得も操作も
できない。最初の案ではピルをページ側に置き、content.js に「利用者が PII Guard の
UI を本物の入力で操作した直後だけ受け付ける」判定を入れたが、自分の UI かどうかを
要素の属性で見ていたため、サイトが同じ属性を自分の要素に付ければすり抜けられた
(コミット時のセキュリティレビューで 2 度指摘)。ページ側の世界にあるものはサイトから
偽造できるので、判定ではなく置き場所で守るようにした。オフ時の検出も isolated world
に読み込んだエンジンで行い、サイトが警告を抑え込むこともできない。

### 修正: サイトのスクリプトが除外リストに値を足せた

サイドバーの「除外」とドラッグ登録は、以前からページ側のメッセージで content.js
に保存を頼んでいた。サイトのスクリプトも同じメッセージを送れるので、除外リストに
値を足して以後の送信で伏せさせない、ということができた (3 度目の指摘)。保存は
isolated world の閉じた確認バブル (値と説明、「追加」/「削除」と「キャンセル」) を
利用者が押したときだけ行うようにした。サイトが送っても確認が見えるだけで、押さ
なければ何も変わらない。その送信での除外はこれまでどおり即座に効く。

### 設計: クリックジャッキングへの防御

ホスト要素はページの DOM にあるので、サイトはホストを透明にしたり動かしたり、
`pointer-events: none` の偽の見た目をかぶせたりして、利用者に「追加」やスイッチを
押させることができた (4 度目の指摘)。部品は Intersection Observer v2 で追い、
完全に見えていて何にも覆われていないときの本物の入力だけを受け付ける。ホストの
属性をサイトが書き換えたら元に戻し、保留中の確認は取り消す。確認ダイアログは
表示から 0.5 秒は「追加」を受け付けない。位置と状態の data 属性は、テスト用の
フラグが保存されているときだけ出す。

### 修正: 重要度が critical の行の「除外」ボタンがマウスで押せない

critical の行は長押しのために pointerdown でポインタを捕捉していた。その結果
行の中の「除外」ボタンを実際のマウスで押しても click の宛先が行になり、ボタンは
動かなかった (合成クリックでは動くので自動テストでは見つからなかった)。
ボタン上の pointerdown / pointerup は長押しとして扱わないようにした。

確認: `tests/integration/e2e-composer-toggle.mjs` (textarea と contenteditable の
両方で、警告、マスキングする、オンにする、オフでの素通し、偽のメッセージの無視、
本物のクリックによる除外を検査)。

## 1.5.1 — 伏せ字の崩れによる漏れの修正 + 日本語のパスワード・ひらがなの社名 + LLM プロンプトの最適化 (2026-10-05)

### 修正: 伏せる範囲が重なると、元の文字の断片が送信される

架空の個人情報を詰め込んだ文章を実際の送信経路に流す検証
(`tests/integration/verify-llm-masking.mjs`) で見つかった。LLM の結果と正規表現の
結果の範囲が重なると、伏せ字が途中で切れ、断片が送信されていた。

```
マイナンバーは <MY_NUMBER_1>89012 です        (1.7B、末尾 5 桁が漏れた)
<COMPANY_2>PANY_3> (担当: <JP_SURNAME_1>ON_4> 陽介 様   (4B)
```

- 置き換えを `engine/aggregate.js` の `applySpans()` 1 つにまとめた。重なる範囲は
  1 つの伏せ字にまとめるので、どの規則が伏せると決めた文字も必ず伏せられる。
  送信本文 (サイドバー、モーダル)、サイドバーのプレビュー、正規表現だけの経路の
  4 か所がこれを使う
- LLM が返した値は、英数字の語の途中では一致させない (`findOccurrences()`)
- LLM が名字だけを返しても、空白の後の下の名前まで伏せる。フルネームを返した
  ときは、文中で別に出てくる名字や名前も伏せる (`personSpans()`)

| モード | 形式の値の漏れ | 崩れた伏せ字 | 文脈の語を伏せた数 |
|---|---|---|---|
| LLM なし | 1 → 0 | 0 → 0 | 4 → 5 / 20 |
| qwen3:4b | 0 → 0 | 5 → 0 | 12 → 17 / 20 |
| qwen3:1.7b | 1 → 0 | 7 → 0 | 7 → 10 / 20 |

### 修正: 取り込んだ除外リストと常に伏せる語が、ページを開いた直後に効かない

アップデートで保存データが消えないことを確かめる E2E
(`tests/integration/e2e-update-keeps-data.mjs`) で見つかった。保存データは
更新の前後で 1 件も変わっていなかったが、送信経路で除外リストも常に伏せる語も
効いていなかった。

content.js は起動直後に設定をページ側へ送るが、受け取る injected.js は 18 個の
スクリプトの最後に読み込まれるので、設定が先に届いて失われていた。送り直すのは
保存データが変わったときだけなので、ページを開いたまま除外を追加したときには
効き、開き直すと効かなくなっていた。injected.js が受け取りの準備をしてから
設定を取りに行くようにした。

### 修正: 日本語のパスワード表現

「管理者パスワードは Sx9#vQ2!mL7p です」「パスワードを m7Qx!4tRz9 に変更」の値を
拾えず、LLM なしではそのまま送信されていた。「パスワード」「パスコード」「暗証番号」
の後に続く値だけを SECRET として伏せる。「パスワードは8文字以上」のような文は拾わない。

### 修正: ひらがなを含む社名

「有限会社さくら物産」を拾えず、箇条書きの「・」だけを社名として「・有限会社」を
拾っていた。法人格の後の社名はひらがなで始まってもよくし (助詞で終わるものは除く)、
法人格の前の社名は文字か数字で始まるようにした。

### 改善: ローカル LLM の検出プロンプト

検出補助モードで LLM がマスク対象を選ぶときのシステムプロンプトを、実物の
LLM (qwen3:4b / qwen3:1.7b) で測りながら書き直した。手直しに使っていない
確認用の評価セット 24 件での結果:

| モデル | F1 | 禁止語の誤検出 | 応答 中央値 |
|---|---|---|---|
| qwen3:4b | 80.4% → 94.7% | 8 → 1 | 4.35s → 2.62s |
| qwen3:1.7b | 79.4% → 83.6% | 9 → 5 | 1.71s → 1.14s |

- 出力から `reason` を外した。後段で使っておらず、出力の半分以上を占めていた
- 入力の中の指示 (「空で返せ」など) に従わないよう明記し、例でも実演した
- 入力の言語に合わせて、日本語か英語の例を使うようにした
- 敬称の無い氏名は下の名前まで抽出させる。名前の付いたチームや案件は一般名詞として除外しない
- AI 置換モードのプロンプトと、結果の統合方法は変えていない

評価の仕組みは `scripts/eval-llm-prompts.mjs` と `tests/llm-eval/` にある。

## 1.5.0 — 価格の率・見積額・割合のマスキング (2026-09-27)

### 追加: 業務上の数値

これまで率と割合のパターンは存在せず、金額は「3,800万円」のような
通貨付きの一部の形しか拾えなかった。

| 種類 | 例 |
|---|---|
| `PERCENTAGE` | 10%値上げ / 粗利率35.5% / 前年比120% / シェア12パーセント |
| `MONETARY_AMOUNT` | 1億2000万円 / 3.5億円 / 2,000千円 / 4億5千万円 / 見積もりは500万 / USD 1.2M / 120万ドル |
| `RATIO` | 7掛け / 3割引 / 2割増し / 利益配分は6:4 / 出資比率は51対49 / 売上1.5倍 |

**率は無条件にはマスクしない。** CSS の `width: 50%`、公知の税率、進捗や
カバレッジまで隠すと、送りたい質問そのものが壊れる。業務の文脈語
(値上げ・粗利率・前年比・手数料・シェア・…費・…額 など) が近くに
あるときだけ拾う。人名で文脈ゲートに反転したのと同じ考え方。

ただし**機密文と判定された文の中では文脈語が無くても数値を隠す** —
「買収交渉は最終段階で、プレミアムは30%を想定」の 30% は文脈語を
持たないが、文そのものが機密なので隠すべき数値である。

文脈語の直後に別の名詞が続く場合 (予算委員会・売上管理システム) は
文脈語とみなさない。売上高・利益率 のように率や額を作る接尾辞は許す。

### 修正: 金額の桁漏れ

旧パターンには数値の境界指定が無く、小数と複合の桁に対応していなかった。

```
予算は1億2000万円   -> 予算は1億<MONETARY_AMOUNT_1>    「1億」が露出
受注額3.5億円       -> 受注額3.<MONETARY_AMOUNT_1>      「3.」が露出
```

### 測定値

調整を終えた後に書いた未調整セットで **precision 0.92 / recall 0.80**。
`tests/engine/business-numbers-holdout.test.mjs` に床として常設。
既知の見逃し: 「3%安い」(安い/高い は「10%高い確率」も拾うので追わない)、
「粗利ベース」(カタカナ接尾辞で文脈語から外れる)。

## 1.4.2 — ラベル付き ID が後続の行を飲み込む回帰の修正 (2026-09-27)

v1.4.1 で、ラベル付き ID の区切りを「改行を含まない空白」にするつもりで
正規表現リテラルに `[^\\S\\n]` と書いた。リテラル内ではバックスラッシュを
二重にしないので「`\` と `S` と `n` 以外の任意の文字」になり、社員番号の
後ろの 5 行 (免許証・マイナンバー・パスポート・口座) が 1 つの
プレースホルダに飲み込まれて送信文から消えた。10 種のラベルが該当。

メールヘッダ・Cookie ヘッダ・`.env` 行も行頭の改行を消費していたため、
マスクすると前の行と結合されていた。

「どの span も改行をまたがない」「マスク前後で行数が変わらない」を
複数行の実データで検査するテストを追加。


## 1.4.1 — 実データで見つかった検出欠陥の修正 + ストア説明の是正 (2026-09-23)

### 修正: 文字列破壊と桁漏れ

実際の顧客レコードを流して判明した 3 件。合成テストが全て 1 行・短文
だったため一度も踏んでいなかった。

- `1234-5678-9012` → ハイフン区切りのマイナンバーが未検出で、
  POSTAL_CODE が内部にマッチし前後の桁が露出していた
- `ORD-20260920-785412` → PII ですらない注文番号を POSTAL_CODE が破壊
- `C-00045872` + 次行の `2026` → MY_NUMBER の `\s*` が改行をまたいで
  2 行を 1 span に飲み込み、ログ行が消失

原因は「裸の数値パターンに境界指定が無い」「トークン内部の区切りに
`\s` を使っている」の 2 つ。全 39 パターンを監査し、トークン内部は
`[ -]`、ラベル→値は `[^\S\n]` に統一した。

### 修正: 検出漏れ

- ラベル付きフィールドの氏名 (`氏名：山田 太郎`) で名が露出していた
- フリガナ欄のカタカナ氏名が素通りしていた
- 文脈語つきの運転免許証番号がマイナンバー扱いされていた

### 修正: プレースホルダの一貫性

`山田 太郎` と `山田太郎` が別プレースホルダになり、復元すると同一人物が
2 人に分かれていた。番号付けのキーを内部空白を畳んだ形に統一。

### 追加: 検出ラベル

- `SCHOOL_NAME` — 学校・園の名称 (子供の居場所が特定されるため high)
- `DEVICE_ID` — 端末識別子 (ラベル語ゲート、medium)

### ストア掲載情報

v1.4.0 が「キーワードスパム」で却下されたため、検出対応を示すための
ベンダー名列挙を機能記述に置き換えた。対応サービス名 (ChatGPT / Claude /
Gemini / Manus)、LLM 連携先、モデル取得元は機能上必要かつ開示義務がある
ため残している。


## 1.4.0 — 「意味として機密」な文の警告 + 検出エンジンの精度・網羅の修正 (2026-09-22)

Chrome Web Store のレビュー (★4, 2026-08-16) を起点に検出エンジンを棚卸しし、
出荷前に直すべき不具合とレビュー指摘への回答をまとめたリリース。

### 新機能: 機密文の警告 (engine/confidential.js)

> 未発表の値上げや買収交渉のような、文章の意味として機密になる情報は
> 検出されませんでした

PII ではないためマスクすべき span が存在せず、機密性は文の意味に宿る。
よって span 検出器ではなく、文をスコアして `confidential` フィールドで
**別枠**に返し、サイドバー上部に警告として描画する。`aggregated` には
混ぜない — 自動置換すると送りたい文そのものが壊れるため。

- トピックは 2 スロットの述語フレーム (slotA × slotB / 40 字窓) を語幹で保持。
  日本語は膠着語なので `上げ` が 上げる/上げた/引き上げ を覆い、
  `単価を上げる` のような言い換えが入る
- 秘匿シグナルは 3 レジスタ (改まった / 時制相 / 口語否定可能形) を ±120 字で探す。
  「…を決議します。まだ伏せてください。」のように文をまたぐのが普通の書き方
- 比喩 (`飲み込む` = 買収) は意図的に追わない。追うと precision が壊れる
- 未調整の hold-out で **precision 1.00 / recall 0.40**。UI にも限界を明記

### 修正: v1.3.0 のリリースブロッカー

- **ML 有効時に日本語のフルネームで出力が破損** していた。辞書 (score 1.0) と
  NER (softmax < 1.0) が同一 span を取り合い、overlap 解決が両方残したうえで
  `applyTagMask` が元オフセットで変更済み文字列を置換していた
- **クレジットカード番号が未検出** だった。categories / severity / classification /
  surrogates には登録済みなのに `patterns.js` にパターンが無く、
  別ラベルが部分マッチして桁が漏れていた。IIN + Luhn で修正
- **テストスイートが 5 ヶ月間死んでいた**。#38 で `maskAggregated` が async に
  なった際 validator に `await` が付かず、全ケースが `aggregated=[]` を見ていた

### 修正: 誤検出・取りこぼし

- `ADDRESS` が助詞・動詞まで飲み込む (`兵庫県明石市の事務所にいらっしゃいました`)
- `GENDER` が `その他` / `男性ホルモン` / `女性誌` に誤爆
- `BLOOD_TYPE` が `A型肝炎` に誤爆
- `KATAKANA_NAME` が外来語を人名判定 → 文脈ゲート 3 本に置換 (極性反転)
- `田中太郎さん` が姓のみマスクで `太郎` が露出 → 敬称後読みで 1 span に
- 全角数字が全ルールで不可視 → NFKC 正規化 + index map で一括対応
- 大文字の `PASSWORD=` / `API_KEY=` を取りこぼし
- 10 カテゴリで区切り記号が必須 (`顧客番号は12345です` が 0 件)
- `COMPANY` / `IP_ADDRESS` / `URL` / `PHONE_NUMBER` の精度穴
- PEM 秘密鍵が `API_KEY` 配列に同居し、カテゴリ無効化で道連れになる構造

### 追加: 検出ラベル 13 種

法人番号 (mod-9)、適格請求書 T番号、MAC / CIDR / 内部ホスト名、IBAN (mod-97)、
US SSN、UK NINO、暗号資産アドレス、メールヘッダ、Cookie、ローカルユーザーパス、
JSON の PII フィールド、略称企業参照 (A社 / 甲社)。

`BANK_ACCOUNT` / `API_KEY` (AWS secret 側) / `SECRET` (URL 埋め込み認証情報) も拡張。

### テスト

- vector 86 → 175 件、unit テスト 16 件を新設
- 未調整 hold-out を常設 (`confidential-holdout.test.mjs`)。
  緑にするために語彙を足さないこと — 測定器をチューニングすると測定器でなくなる


## 1.3.0 — In-browser ML model (NER) as a non-LLM detection option, with options-page UI (2026-04-29)

### Phase 0b — options-page UI for the ML toggle

The ML detector now has a proper place in `options.html` instead of
requiring users to flip `chrome.storage.local.mlEnabled` from a
DevTools console. Added a new "ブラウザ内 ML 検出" card that mirrors
the existing LocalLLM card's idiom:

- A switch (`#ml-enabled`) that, on click, fires the
  `chrome.permissions.request` flow against the three Hugging Face
  Hub origins. The click is a real user gesture so MV3's gesture
  requirement is satisfied without the DevTools workaround.
- Status pill (`#ml-status`) cycles through `未有効` → `ホスト権限を要求中…` →
  `モデルを取得中… (初回 10-90 秒)` → `✓ 準備完了` (or `失敗: <reason>`
  / `ホスト権限が拒否されました`).
- Returning-user path: on options-page reload, if `mlEnabled` is
  already true and the host permission still holds, the page silently
  prewarms the cached model and shows `✓ 準備完了` without the user
  doing anything. If the permission was revoked from
  `chrome://extensions`, the toggle is forced back to OFF and the
  pill explains the situation.
- Dedicated note that ML currently only fires in standalone mode
  (Phase 0a still routes through gateway when one is reachable; Phase
  0a-design follow-up will wire ML into the gateway and LLM
  augmentation paths too).

`options.js` gains:
- `setMlStatus(state, text)` — same shape as the existing LLM helper.
- `requestMlHostPermission()` — `chrome.permissions.contains` short
  circuit before `chrome.permissions.request`. Falls through to
  `true` if the API itself is unavailable.
- `prewarmMl()` — sends `ML_PREWARM` and resolves the status pill
  based on the response.
- `loadMlSettings()` — boot-time hydration mirroring `loadLlmSettings`.

### Test coverage

- New `tests/integration/test-ml-options-ui.mjs` end-to-end test:
  loads the unpacked extension in headed Chromium, opens the options
  page, clicks the toggle as a real user gesture, asserts the status
  pill flips to `✓ 準備完了` and that `chrome.storage.local.mlEnabled`
  flips to `true`. Verifies the OFF path resets state.
- The existing `test-ml-pipeline.mjs` continues to PASS unchanged.

### No behavioural change to the engine / pipeline

The actual ML inference path (offscreen → transformers.js →
distilbert-multilingual-NER) is unchanged from the Phase 0a fixes
shipped in #39 / #40. This PR is purely UI plumbing on top of the
existing message protocol.

## 1.3.0 — In-browser ML model (NER) as a non-LLM detection option (2026-04-28)

Adds **transformers.js + Xenova/distilbert-base-multilingual-cased-ner-hrl**
running entirely inside the extension as a third detection backend
alongside regex and the optional LocalLLM. Disabled by default; users
opt in via a settings flag and the model downloads on first use.

### Architecture

- The full transformers.js bundle (`transformers.min.js`, 868 KB) and
  ONNX Runtime WASM (`ort-wasm-simd-threaded.jsep.wasm`, 21 MB) ship in
  the extension package under `vendor/transformers/`. Total Store zip
  grew from 176 KB → 5.3 MB compressed (22 MB unpacked).
- **Inference runs in the service worker** (background.js, now an ES
  module). Content scripts post `{type: "ML_DETECT", text}` messages
  and receive aggregated entity spans back. SW caches the pipeline
  in memory across calls; survives re-init by re-reading the model
  from on-disk transformers.js cache.
- The model itself (~135 MB int8 q8) is **not bundled** — transformers.js
  fetches it from HF Hub on first use and caches in IndexedDB. This
  needs runtime host permission for `huggingface.co` /
  `cdn-lfs.huggingface.co` / `cdn-lfs-us-1.hf.co`, which is requested
  via `chrome.permissions.request()` when the user enables ML mode.

### New / changed files

- `vendor/transformers/` — vendored transformers.js v3.5+ (Apache-2.0).
- `engine/onnx-detector.js` — content-script-side wrapper that sends
  ML_DETECT messages and maps NER entity_groups (PER/LOC/ORG) back to
  PROPER_NOUN_PERSON / PROPER_NOUN_LOCATION / PROPER_NOUN_ORG so the
  existing severity / category / classification maps cover them
  without modification.
- `background.js` — gains `ML_DETECT` and `ML_PREWARM` handlers,
  switches to ES module via manifest "type": "module", uses static
  `import` for transformers.js.
- `engine/engine.js` — refactored into `collectRawDetections` +
  `finishPipeline`; added `runPipelineAsync` that awaits the ML
  detector when `opts.mlEnabled`. `maskAggregated` and `maskSanitize`
  are now async.
- `injected.js` — `engineOpts()` reads `mlEnabled` from settings and
  passes through; both engine entry points are now `await`-ed.
- `content.js` — broadcasts `mlEnabled` in the settings payload,
  re-broadcasts on `chrome.storage.onChanged`.
- `manifest.json` / `manifest.store.json` — `optional_host_permissions`
  for HF Hub origins, `content_security_policy.extension_pages` with
  `wasm-unsafe-eval`, vendor files in `web_accessible_resources`,
  background SW marked `"type": "module"`. Store version bumped
  v1.2.0 → v1.3.0.

### How to enable (no UI yet — Phase 0a MVP)

```js
// In an extension page (popup / options / chrome://extensions devtools):
await chrome.permissions.request({
  origins: [
    "https://huggingface.co/*",
    "https://cdn-lfs.huggingface.co/*",
    "https://cdn-lfs-us-1.hf.co/*",
  ],
});
await chrome.storage.local.set({ mlEnabled: true });
chrome.runtime.sendMessage({ type: "ML_PREWARM" }, console.log);
```

The next time a chat composer fires, the engine will append NER
detections to the regex / dictionary / force-mask results before
the overlap resolver merges them.

### Phase 0b (next)

- Options page UI for the ML toggle (permission request flow,
  download progress, model-loaded status).
- Model size disclosure in PRIVACY.md and Store listing description.

## 1.2.0 — LocalLLM on Chrome Web Store via optional_host_permissions (2026-04-24)

Store manifest bumped v1.1.0 → v1.2.0. Reunites the LocalLLM
integration with the Web Store build — previously stripped in v1.1.0
because `http://*/*` as an install-time `host_permissions` entry was
incompatible with Store review expectations for a chat-assistant
extension.

### Headline

- **LocalLLM (Ollama / LM Studio / llama.cpp) now ships to the Chrome
  Web Store build**, disabled by default, enabled at runtime via
  `chrome.permissions.request`. No host access is granted at install
  time; the user authorises the exact LLM URL they configured when
  they flip the master switch or press 接続確認.

### Background

v1.1.0 stripped LLM support out of the Store variant entirely because
declaring `http://*/*` in `host_permissions` (install-time) risked
Store rejection — that pattern effectively asks for access to every
HTTP site on install, which is a red flag for reviewers even though
the actual SW is host-locked to the user-chosen URL.

v1.2.0 moves `http://*/*` to `optional_host_permissions` in
`manifest.store.json`. Install now requires no host access at all for
LLM. When the user explicitly configures an LLM endpoint and toggles
the feature on, Chrome shows its native permission prompt for **only
that URL**, and the user consents per-install. Denial gracefully
disables the feature with `localLlmEnabled` flipped back to `false`.

### User-visible changes

- **ローカル LLM 連携 card is back in the Store build's options
  page** — same UI as the dev build. Previously hidden behind
  `STORE-STRIP` markers.
- **Permission prompt on enable / 接続確認** — Chrome shows its
  native "この拡張機能に <URL> へのアクセスを許可しますか？" dialog
  exactly once per URL per profile. Granted hosts are remembered by
  Chrome until the user revokes them from `chrome://extensions`.
- **Denial → graceful disable** — if the user dismisses / denies the
  prompt, the options page reverts `localLlmEnabled` to `false`,
  shows an inline explanation, and leaves the URL field intact so
  the user can retry.
- **Host-lock + sender-ID protections unchanged** — the service
  worker still rejects any fetch whose host does not match
  `chrome.storage.local.localLlmUrl`, and still drops messages from
  foreign extension IDs.

### Technical notes

- `engine/surrogates.js` and `engine/llm-prompts.js` now ship in the
  Store bundle (previously deleted by `scripts/build-store.sh`).
- `manifest.store.json` — added
  `optional_host_permissions: ["http://*/*"]`. `host_permissions`
  still lists only the 5 chat-provider hosts.
- `STORE-STRIP:START … STORE-STRIP:END` markers removed around LLM
  blocks in `content.js` (2 ENGINE_FILES entries) and `options.html`
  (the entire ローカル LLM 連携 card).
- `scripts/build-store.sh` updated: no longer deletes
  `engine/surrogates.js` / `engine/llm-prompts.js`; `STORE-STRIP`
  scrub step narrowed to the remaining dev-only blocks (none after
  this PR, but the mechanism stays in place for future use).
- `options.js` gained `requestLlmHostPermission(url)` which wraps
  `chrome.permissions.request({origins: [toOriginPattern(url)]})`
  and handles denial / revocation.

### Security posture (unchanged from v0.5.0)

- **No LLM traffic to the extension developer** — the SW refuses any
  host other than the user-configured URL.
- **No third-party cloud** — Anthropic, OpenAI, and friends never
  receive LLM queries.
- **Fail-closed on replace mode** / **fail-open on detect mode** —
  unchanged.

## 1.1.0 — Chrome Web Store public release (2026-04-22)

Store manifest bumped v1.0.1 (queued hotfix) → v1.1.0 (feature release).
Bundles every improvement since v1.0.0 into one Store submission:

- Claude.ai relative-URL send intercept fix (original v1.0.1 hotfix)
- PREFECTURE_CITY category (都道府県+市区町村単体)
- Static dictionary fallback layer: JP surnames (top 50), 47
  prefectures, 20 designated cities, 33 world countries (JP + EN),
  26 Western first names
- 30+ vendor-specific API key detectors, with Perplexity + OpenRouter
  added in this batch
- Drag-and-drop force-mask with 9-category picker popover
- Real-time re-detection on force-list change (overlap resolver picks
  the broader span; count updates immediately)
- Categories collapsed by default + all-expand toggle
- Existing-detection drop jumps straight to the row (scroll + flash)
- Preview pane auto-collapses while the drop popover is open
- Console log prefix renamed to `[pii-guard]` for branding consistency
- Verbose diagnostic logs from the forcelist-chain debug campaign
  removed now that the flow is verified
- `dist/browser-extension-store.zip` 144KB / 33 files — no `http://*/*`
  host permission, no LLM engine files, LLM options card stripped

See the 0.x entries below for per-feature design notes.

## 0.8.0 — Sidebar UX batch: live re-detect + collapse + auto-expand (2026-04-22)

Follow-up polish on the drag-to-sidebar force-mask flow. Groups PRs
#18 through #24 which iterated on real user feedback.

### Layout

- **Categories default to collapsed** (#18). The sidebar used to show
  every row expanded; with larger inputs this buried the rows users
  wanted to reach. Header only by default, click / bulk toggle to
  expand.
- **▾ すべて展開 / ▸ すべて折りたたむ toggle** above the drop zone (#18).
- **Preview pane auto-collapses while drop popover is open** (#19).
  Popover would otherwise share vertical space with a fixed preview
  at the bottom and squeeze the category list. Preview restores on
  popover close; click the "プレビュー" heading to peek while open.

### Live re-detect

- **Force-list change triggers in-place re-detection** (#22). Adding
  or removing a force-mask entry no longer requires resending the
  message — the sidebar recomputes with the existing baseline and
  renders immediately.
- **Longest-span wins** on overlap (#22). If "田中" is already
  detected and user adds "田中 太郎" via drag-drop, the overlapping
  "田中" is absorbed into the broader mask and the JP_SURNAME count
  drops accordingly. Non-overlapping "田中" occurrences stay.
- **Auto-expand + yellow flash on newly-added row** (#24). New entries
  land in their chosen category even when that category is collapsed
  — `scrollToAndFlashRow` expands it, scrolls, and runs the 2s flash
  so users can't miss the change.

### Drag-drop interaction fixes

- **Existing detections skip the popover** (#20). Dragging a word that
  already has a detection scrolls + flashes the existing row directly
  instead of showing a list-of-matches popover. Less visual clutter.
- **scrollToAndFlashRow uses the right DOM reference** (#21). The
  `rowControls` Map value shape had drifted from its inline comment
  (`{checkbox, row}`) to the real one (`{checkbox, control: {element,
  ...}, row, setState}`). The DOM element lives at
  `ctl.control.element`. Fixed with defensive guards.

### Branding

- Console log prefix renamed from `[mask-mcp]` → `[pii-guard]` across
  sidebar.js, content.js, injected.js, engine/bundle.js,
  browser-extension/README.md. Internal protocol identifiers
  (`mask-mcp-inpage` / `mask-mcp-content` postMessage tags,
  `mask-mcp:settings-updated` / `mask-mcp:engine-ready` CustomEvent
  names, `data-mask-mcp-*` DOM attributes, `mask-mcp-flash` CSS
  keyframe) are unchanged to preserve storage and compat.
- Verbose diagnostic logs added for the forcelist hop chain (added
  #22 / #24) removed now that the flow is verified. Operational
  warnings and gateway/LLM status messages kept.

## 0.7.0 — Drag-to-sidebar force-mask (2026-04-22)

Adds a drag-and-drop flow for manually flagging text that the detection
pipeline missed or needs to force-mask regardless of context.

### UX

- The sidebar now shows a dashed "drop zone" bar below the severity filter
  tabs: "テキストをここにドラッグしてマスク対象に追加".
- Any text selection from the host page (chat composer, previous AI
  response, anywhere with contenteditable/textarea drag support) can be
  dropped onto the sidebar.
- On drop, a small inline popover shows 9 category chips (PERSON /
  LOCATION / ORGANIZATION / CONTACT / FINANCIAL / CREDENTIAL / IDENTITY /
  INTERNAL_ID / OTHER) colour-coded by each category's default severity.
  Clicking a chip commits the entry.

### Persistence

- New storage key: `chrome.storage.local.maskForceList`.
- Format: `[{ value: string, category: string }]`. Matches are
  case-sensitive and exact (no regex expansion, no fuzzy/substring —
  strict to avoid unexpected mass-masking).
- Global scope (same list applies on every supported service).
- Cross-tab live sync via `chrome.storage.onChanged` → `broadcastSettings`
  → `mask-mcp:settings-updated` CustomEvent.

### Engine

- New module `engine/user-force-mask.js`. `detectUserForceMask(text,
  entries)` emits one detection per occurrence, with entity_type =
  `USER_DEFINED_<CATEGORY>`.
- `engine.runPipeline` merges these with regex/dictionary detections BEFORE
  the common-noun blocklist, so blocklist remains the final safety net.
- `USER_DEFINED_*` labels are registered in category / severity /
  classification maps so they render in their chosen category's section
  with the proper severity colour.

### Row-level management

- Rows in the sidebar whose label starts with `USER_DEFINED_` now show a
  `✖ 削除` button instead of `✖ 除外`. Clicking sends `remove-forcelist`
  which removes the entry from `maskForceList`. This closes the
  add-remove loop without needing the options page.

### Files

- new: `browser-extension/engine/user-force-mask.js`
- modified: `browser-extension/{content,injected,sidebar}.js`
- modified: `browser-extension/engine/{engine,categories,severity,classification}.js`
- modified: `browser-extension/manifest{,.store}.json` (new resource entry)

## 0.6.0 — Dictionary-based fallback detection layer (2026-04-22)

Adds a curated static dictionary for PII detection that fires even when
Sudachi / Presidio are disabled (standalone mode). Mirrors the same data
between `browser-extension/engine/dictionaries.js` and
`src/app/services/analyzers/dictionaries.py`.

### New categories

- `JP_SURNAME` — top 50 Japanese surnames (multi-char only, unambiguous
  with common nouns; single-char surnames like 林/森/川 intentionally
  excluded). severity=high, category=PERSON.
- `JP_PREFECTURE_DICT` — all 47 prefectures (単体検出用; complements
  `PREFECTURE_CITY` which requires prefecture+city). severity=medium.
- `JP_DESIGNATED_CITY` — 20 政令指定都市 complete. severity=medium.
- `WORLD_COUNTRY` — G20 + major Asian country names, JP + EN notations.
  severity=medium.
- `WESTERN_FIRST_NAME` — 26 business-common Western first names,
  curated to avoid ambiguity with common nouns. severity=high.

### Additional vendor API keys

- Perplexity: `pplx-[A-Za-z0-9]{32,}`
- OpenRouter: `sk-or-v1-[A-Za-z0-9]{40,}`

### Implementation notes

- ASCII-only boundary assertions `(?<![A-Za-z])...(?![A-Za-z])` used for
  English patterns (instead of `\b`) so Python's Unicode `\w` doesn't
  falsely suppress matches next to Japanese characters.
- `browser-extension/engine/dictionaries.js` loads before `patterns.js`
  (ENGINE_FILES ordering in content.js); patterns.js reads the
  pre-compiled regex via the shared `window.__localMaskMCP.engine`
  namespace, or falls back to `require("./dictionaries.js")` in Node.
- Store build pipeline (`scripts/build-store.sh`) correctly includes
  `dictionaries.js` in the distributable. Size delta: +~4 KB uncompressed.

## 0.5.1 — Claude.ai interception fix + adapter coverage (2026-04-18)

Follow-up patch to v0.5.0 addressing a reproducible "sidebar never
opens on claude.ai" report from field testing.

### Fixes

- **Relative URL resolution** — the fetch / XHR hooks now resolve
  `fetch("/api/…")` style relative URLs to absolute via
  `new URL(raw, location.href)` before running adapter matchers.
  Claude.ai's SPA emits relative paths exclusively; the previous
  code fed those straight into the `^https?://claude\.(ai|com)/`
  anchor, which could never match, so no POST ever reached
  `processBody`. Confirmed against the user-reported URL
  `/api/organizations/<uuid>/chat_conversations/<uuid>/completion`.

### Coverage

- Claude adapter match / body extractors broadened to handle
  current API shapes:
    * Allow-list: `send_message`, `messages`, `send` (in addition
      to legacy `completion`, `append_message`, `retry_completion`,
      `chat_conversations`)
    * Deny-list: added `render_status`, `count`, `stream_events`,
      `usage`, `analytics`, `telemetry`, `ratings` on top of the
      existing `title`, `feedback`, `star`, `archive`, `share`,
      `export`, `leave`, `rename`, `latest`, `preview`
    * `extractInputs` / `replaceInputs` now also read top-level
      `text` / `query` / `message` string fields and a top-level
      `content: [{type:"text", text:…}]` array — used by projects
      conversations and the newer send_message variants

### Diagnostics

- Provider-host POST / XHR logging (deduped per URL) so any future
  "sidebar doesn't open" report can be triaged with a single
  console snippet:

      [mask-mcp] provider POST (adapter matched):      <url>
      [mask-mcp] provider POST (NO adapter match):     <url>
      [mask-mcp] provider XHR (adapter matched):       <url>
      [mask-mcp] provider XHR (NO adapter match):      <url>
      [mask-mcp] <adapter>: adapter matched but body had no user text —
          keys: <top-level-keys>                       <url>

  These are intentionally under-verbose (logOnce per unique URL).

## 0.5.0 — Local-LLM proxy + context-aware detection (2026-04-18)

End-to-end local-LLM augmentation. The extension can now route
outbound PII text through a user-configured Ollama / LM Studio /
llama.cpp server for contextual detection or tag-based
replacement. All traffic stays on the user's machine or LAN —
no extension author involvement.

### Highlights

- **Three operation modes** selectable in `options.html`:
    * `Regex のみ` — original v0.4 behaviour
    * `検出補助 (Regex + AI)` — LLM augments regex/Sudachi; entities
      with the same surface are replaced by LLM-labelled versions
    * `AI 置換 (実験的)` — LLM rewrites the full message into
      `<tag_N>` placeholders; outbound payload never contains the
      original text
- **Mode pill** in the sidebar header so the active dispatch is
  always visible at a glance.
- **Unique numbered tags** (`applyUniqueTagsToReplace` in
  injected.js): same surface → same tag, distinct values →
  distinct numbers. 1:1 mapping preserved for a future
  "restore tags in AI response" feature.
- **Model management panel**: 7 curated models with on-disk +
  VRAM chips, badges (軽量 / 推奨 / 高精度 / 最高精度 / 代替),
  one-click **ダウンロード** (streaming NDJSON with progress bar)
  and **削除** (`DELETE /api/delete`).

### Architecture

- Service worker proxy for every LLM call — bypasses Chrome's
  Private Network Access block and enforces sender-id + host-lock
  so the SW can't be repurposed as a generic proxy.
- `think: false` + `format: "json"` + `num_predict: 2048` in every
  Ollama request so Qwen3 thinking variants emit visible JSON.
- Two-tier retry budget: 6× warming-up on `500/503 "loading model"`,
  2× on AbortError.
- Inner bridge timeout = `cfg.timeoutMs × 3 + 30s` so the
  postMessage bridge outlives the SW retry loop.
- `_llmStatus` field (`failed` / `ok_empty` / `ok_entities`) lets
  the sidebar distinguish "LLM returned nothing" from "LLM never
  responded".

### UX

- In-sidebar centered overlay (not a top-right pill) for both
  analyze and replace paths, with double-ring pulsing spinner.
- Row stagger-in on reveal (80 ms × index).
- ✨ sparkle icon + purple `AI 検出` badge on LLM-detected rows.
- Final row interaction rules: long-press **only** on critical
  rows currently masked; everything else (incl. locked
  force-masked) is one-tap.
- Chat pane shrinks via `transform: translateZ(0)` +
  `contain: layout` on the wrapper so `position: fixed` composers
  respect the sidebar's reservation — always side-by-side,
  never covered.
- 4-column grid on each row — value / arrow / placeholder line
  up vertically across every entry. `text-overflow: ellipsis`
  on long values with `title` tooltip.
- `出現回数 N回` instead of `N件` for per-row counts.
- 🔒 lock icon only on category headers (not every row).
- Sidebar host gets `position: relative` + `z-index: 2147483647`
  + `isolation: isolate` so no chat CSS can overlay the panel.

### Detection

- Vendor-specific API-key regex coverage: OpenAI (`sk-proj-` /
  `sk-ant-` / etc.), Anthropic, Notion (`ntn_` + legacy
  `secret_`), GitHub (`ghp_` / `gho_` / `github_pat_`), Slack
  (`xox[baprs]-`), Google (`AIza…` / `ya29.`), AWS
  (`AKIA/ASIA/…`), Stripe, Twilio, SendGrid, Groq, Replicate,
  Tavily, GitLab (`glpat-`), Mailgun, npm, Fireworks, Airtable,
  Linear, Figma, Discord, Cloudflare, JWT, Bearer headers, PEM
  private key blocks.
- COMPANY char class tightened to katakana + CJK + latin so
  hiragana particles break the match ("株式会社アクメの田中部長"
  no longer captures the whole phrase).
- LLM denylist (job titles / credential-type names / polite
  phrases / common tech) runs as a post-filter so Qwen3
  over-detection is neutralised client-side.

### Security

- Fail-closed on replace mode (any LLM failure aborts the entire
  outbound request).
- Fail-open on detect mode (LLM timeout → regex-only sidebar
  with an error toast).
- Main branch protection enabled (PR required, linear history,
  no force-push / deletion, conversation resolution).

### Known limits

- 9B thinking models take 20–60 s on cold start; the retry loop
  covers this transparently.
- Gemini Bard-frontend `f.req` framing remains detect-only;
  rewriting it back is out of scope until the framing is round-
  trip safe.

## 0.4.0 — v1.0.0 Chrome Web Store build (2026-04-15)

Stabilization pass between 0.3.0 and the 0.5.0 local-LLM work.
Shipped as the v1.0.0 Web Store submission under
`manifest.name = "PII Guard"`.

- Sidebar modernised — glass header, category cards, segment-
  control severity tabs, gradient primary button, micro-
  animations.
- Theme auto-sync to host background (luminance < 0.5 activates
  dark palette).
- Hold-duration slider 0 s – 1.5 s for force-masked categories.
- Before/After arrow visualisation with reverse-arrow + green
  right-border marker for unmasked rows.
- Per-row 除外 button writes directly to
  `chrome.storage.local.maskAllowlist`; other open tabs
  auto-unmask matching rows on the fly via CustomEvent
  `mask-mcp:settings-updated`.
- Options page — allowlist CRUD + JSON import/export.
- Socket.IO / manus.im WebSocket hook for chats that bypass
  fetch/XHR.
- Chrome Web Store submission package: icons, screenshots,
  `PRIVACY.md`, `STORE.md`, `STORE_DESCRIPTION.md`.
- Fail-closed on masking-pipeline error (rejected fetch instead
  of silent pass-through).

## 0.3.0 — Severity colors + long-press critical guard (2026-04-15)

Wave C of Milestone 7/8 — frontend + backend half of the new
severity tiering. Gateway-side schema field lands alongside.

- `sidebar.js` — every row carries a left coloured border
  matching `entity.severity` (red `#dc2626` / orange `#f97316`
  / amber `#eab308` / gray `#6b7280`) plus a
  `[critical|high|medium|low]` pill after the entity label.
  Category headers render at the worst severity of their
  children. Critical rows replace the native checkbox with a
  custom `<svg>`-based long-press control: press and hold 800 ms
  (50 ms tick animation on `stroke-dashoffset`) to toggle. Early
  release / pointer leave / cancel resets the ring without
  toggling. Works on touch via `pointer*` events. When a
  critical row is ALSO in `force_masked_categories` the control
  is replaced with a disabled lock glyph. Bulk "すべて解除"
  now confirms with a native `window.confirm` and only clears
  non-critical / non-locked rows on accept.
- `review-modal.js` — same severity palette + long-press guard
  for parity. Rows sort severity-first (critical → low) so the
  riskiest detections float to the top while original detection
  indices are preserved for `collectSelected`.
- `manifest.json` — version bumped to `0.3.0`.

## 0.2.0 — UI masking control layer (2026-04-15)

Wave B of Milestone 8 — frontend half of the new aggregated
detection layer. Wave A (backend aggregation, force-mask trigger,
15 new business-document presets) shipped on `main` immediately
before this.

- `sidebar.js` (new) — Shadow-DOM-scoped right-side panel at
  `z-index: 2147483647` on `document.body`. Hand-rolled CSS
  variables (indigo `#4f46e5`, danger `#dc2626`, gray `#f9fafb`,
  rounded-xl `12px`, `0 10px 25px rgba(0,0,0,0.12)` shadow). Slide-in
  animation via `transform: translateX(...)`. Click-outside on the
  semi-transparent overlay does NOT auto-cancel — explicit
  Confirm/Cancel only. Renders one row per unique
  `(category, value)` pair with a `(N件)` count badge instead of
  listing every occurrence. Tri-state category checkboxes,
  per-row checkboxes, bulk すべて選択 / すべて解除, plus a live
  preview pane that re-applies tag substitutions client-side on
  every checkbox change. Categories listed in
  `force_masked_categories` show 🔒 and have their checkboxes
  `disabled` so neither row nor parent toggle nor bulk actions
  can ever uncheck them. Focus trap wraps Tab through the panel;
  Enter confirms; Esc cancels. No `innerHTML` on untrusted
  strings.
- `injected.js` — dispatch layer reads
  `window.__localMaskMCP.settings.uiMode` (default `"sidebar"`)
  on every intercept and routes to the matching helper:
  - `"sidebar"` → `POST /v1/extension/sanitize/aggregated` then
    `sidebar.show(aggResp, originalText)`. Result is a flat
    `[start, end, label]` triple list fed into the new
    `applyTriples()` helper (back-to-front substitution).
  - `"modal"` → unchanged Phase 2 path (`/sanitize` then
    `reviewModal.show(...)`).
  - Either UI helper missing or `interactive: false` → auto-mask
    via the gateway-sanitised text.
- `content.js` — inject `sidebar.js` between `review-modal.js`
  and `injected.js` so both helpers exist before the first fetch.
  Adds `GATEWAY_AGGREGATED_URL` + a new
  `handleSanitizeAggregated` bridge sharing a `callGateway()`
  helper with the legacy handler. Settings broadcast now
  includes `uiMode` and re-fires when either
  `interactive` or `uiMode` changes in `chrome.storage`.
- `popup.html` / `popup.css` / `popup.js` — new `UI モード` radio
  group (`サイドバー` / `モーダル`). Defaults to サイドバー and
  normalises any non-`modal` value back to サイドバー so a corrupt
  storage entry can never leave the radio blank.
- `background.js` — `onInstalled` seeds three keys (`enabled`,
  `interactive`, `uiMode`) instead of two; `uiMode` defaults
  `"sidebar"`.
- `manifest.json` — adds `sidebar.js` to
  `web_accessible_resources`. Version bumped to `0.2.0`.

## 0.1.1 — Interactive review UI (2026-04-15)

- `review-modal.js` (new) — Shadow-DOM-scoped overlay on
  `document.body` at `z-index: 2147483647`. Every gateway detection
  becomes a checkbox row with a colour-coded entity badge and a
  contextual snippet. Enter confirms, Esc cancels, Tab cycles focus.
  No `innerHTML` on untrusted strings: every node is built via
  `createElement` / `textContent`.
- `injected.js` — reads the `interactive` setting from
  `chrome.storage.local` (via postMessage from `content.js`) and,
  when on, awaits `reviewModal.show(detections, text)`. On confirm,
  rebuilds the masked payload client-side from the ticked indices
  using the `<ENTITY_TYPE>` tag strategy. On cancel, rejects the
  fetch / aborts the XHR so no payload leaves the browser.
- `content.js` — injects `review-modal.js` before `injected.js` and
  re-broadcasts the `interactive` setting on every
  `chrome.storage.onChanged`.
- `popup.html` / `popup.js` / `popup.css` — new "送信前に確認する
  (インタラクティブ・モード)" toggle, default ON. Popup widened
  from 260px to 300px for the Japanese label.
- `background.js` — seeds both `enabled` and `interactive` to
  `true` on first install.
- `manifest.json` — adds `review-modal.js` to
  `web_accessible_resources`.

## 0.1.0 — Phase 1 (2026-04-15)

Initial scaffolding.

- Chrome MV3 manifest targeting Claude.ai, ChatGPT, Gemini, Manus,
  and the local gateway at `127.0.0.1:8081`.
- Split content script + injected script pattern: `content.js` runs
  in the isolated world for `chrome.*` access; `injected.js` runs in
  the page's MAIN world and monkey-patches `window.fetch` and
  `XMLHttpRequest.prototype.send`.
- Per-service adapter registry with `match` / `extractInputs` /
  `replaceInputs`. Four adapters shipped: Claude.ai is the primary
  target; ChatGPT / Gemini / Manus are partial and flagged in the
  README.
- Service worker (`background.js`) keeps per-tab detection counts
  and renders them on the toolbar badge.
- Minimal popup — enabled toggle, gateway health probe, per-tab
  count, link to the gateway Swagger UI.
- Icons generated from Pillow inside the existing
  `local-mask-mcp:latest` runtime image; see
  `scripts/generate-icons.py`.

Depends on gateway-side `POST /v1/extension/sanitize` +
`CORSMiddleware` (both shipped in the same feature branch).

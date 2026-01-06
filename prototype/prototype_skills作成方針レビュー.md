①プロジェクト開始skill
・prototype_status.mdを作成する・・・・プロジェクトのステータスを管理
・~/.claude/settings.json 　にプロジェクトへのread/edit/write/deny（.env.local）を追加する。

②要件ヒアリングskill・・・・・要件ヒアリング　→ overview.md（概要）を作成し、prototype_status.mdの状況を更新。不明点があればユーザに確認する。
    ↓
③overview.mdを人間がレビュー、問題なければ、prototype_status.mdの状況を更新し、次へ。
　↓
④プロトタイプskill・・・・・・overview.mdが問題なければ、PROTOTYPE.md作成。この中には、複数発生するデータが有れば複数データを準備する、改行する可能性があれば改行するデータを準備する。prototype_status.mdの状況を更新。
    ↓
⑤ドキュメントレビューskill・・・・・要件網羅・矛盾・機能欠落・最新情報のみ（廃止したなどの古い情報は記載しない）チェックし、問題があれば一つ前に戻る。prototype_status.mdの状況を更新。　↓
⑥index.html作成skill・・・・うまくいったコードサンプルと、うまくいかなかったコードサンプルを活用して、PROTOTYPE.mdをもとにindex.html（1つのファイル）を作成。prototype_status.mdの状況を更新。
　↓
⑦コードレビュー.skill・・・・うまくいったコードサンプルと、うまくいかなかったコードサンプルを活用して、コードの問題をチェックする。また、PROTOTYPE.mdに記載の内容が反映できているかをチェックする。問題があれば一つ前に戻る。prototype_status.mdの状況を更新。
　↓
⑧index.htmを人間がレビュー
　↓
⑨フィードバック.skill・・・・ユーザからコメントがあれば、prototype/feedback/feedback_YYYY-MM-DD-HHmm.mdファイルを作成し、そこにコメントを記載する。不明点があればユーザに確認する。prototype_status.mdの状況を更新。
　↓
④に戻る。
※明示的にプロトタイプ完成となるまで続く。
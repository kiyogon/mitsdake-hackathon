export const metadata = {
  title: "プライバシーポリシー | MITSUDAKE",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-text-primary mb-8">
          プライバシーポリシー
        </h1>

        <div className="space-y-6 text-text-secondary">
          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              1. はじめに
            </h2>
            <p>
              MITSUDAKE（以下「本サービス」）は、ユーザーのプライバシーを尊重し、個人情報の保護に努めます。本プライバシーポリシーは、本サービスが収集する情報とその利用方法について説明します。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              2. 収集する情報
            </h2>
            <p className="mb-2">本サービスは以下の情報を収集します：</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Googleアカウント情報（メールアドレス、表示名、プロフィール画像）</li>
              <li>ユーザーが作成したタスク、メモ、ナレッジデータ</li>
              <li>Googleカレンダーの予定情報（連携時のみ）</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              3. 情報の利用目的
            </h2>
            <p className="mb-2">収集した情報は以下の目的で利用します：</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>ユーザー認証およびアカウント管理</li>
              <li>タスク管理機能の提供</li>
              <li>Googleカレンダーとの連携機能の提供</li>
              <li>サービスの改善および新機能の開発</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              4. 情報の共有
            </h2>
            <p>
              本サービスは、法令に基づく場合を除き、ユーザーの個人情報を第三者に提供することはありません。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              5. データの保管
            </h2>
            <p>
              ユーザーデータはSupabase（クラウドデータベース）に安全に保管されます。データは暗号化され、適切なアクセス制御により保護されています。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              6. ユーザーの権利
            </h2>
            <p className="mb-2">ユーザーは以下の権利を有します：</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>自身のデータへのアクセス</li>
              <li>データの修正・削除の要求</li>
              <li>アカウントの削除</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              7. Cookieの使用
            </h2>
            <p>
              本サービスは、認証状態の維持のためにCookieを使用します。これらは本サービスの正常な動作に必要なものです。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              8. ポリシーの変更
            </h2>
            <p>
              本プライバシーポリシーは、必要に応じて更新されることがあります。重要な変更がある場合は、本サービス上でお知らせします。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              9. お問い合わせ
            </h2>
            <p>
              プライバシーに関するご質問やご要望がございましたら、サービス運営者までお問い合わせください。
            </p>
          </section>

          <p className="text-sm text-text-secondary mt-8">
            最終更新日: 2025年1月11日
          </p>
        </div>
      </div>
    </div>
  );
}

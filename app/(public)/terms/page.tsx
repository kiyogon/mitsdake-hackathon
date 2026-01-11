export const metadata = {
  title: "利用規約 | MITSUDAKE",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-text-primary mb-8">利用規約</h1>

        <div className="space-y-6 text-text-secondary">
          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              1. はじめに
            </h2>
            <p>
              本利用規約（以下「本規約」）は、MITSUDAKE（以下「本サービス」）の利用条件を定めるものです。ユーザーは本サービスを利用することにより、本規約に同意したものとみなされます。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              2. サービスの概要
            </h2>
            <p>
              本サービスは、GTD（Getting Things
              Done）に基づくタスク管理アプリケーションです。毎日3つのタスクに集中することで、生産性の向上を支援します。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              3. アカウント
            </h2>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>本サービスの利用にはGoogleアカウントによるログインが必要です</li>
              <li>ユーザーは自身のアカウント情報を適切に管理する責任を負います</li>
              <li>アカウントの不正使用があった場合は、速やかにご連絡ください</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              4. 利用上の注意
            </h2>
            <p className="mb-2">ユーザーは以下の行為を行ってはなりません：</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>法令または公序良俗に違反する行為</li>
              <li>本サービスの運営を妨害する行為</li>
              <li>他のユーザーまたは第三者の権利を侵害する行為</li>
              <li>本サービスを商業目的で無断利用する行為</li>
              <li>不正アクセスやシステムへの攻撃</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              5. 知的財産権
            </h2>
            <p>
              本サービスに関するすべての知的財産権は、サービス運営者に帰属します。ユーザーが作成したコンテンツの権利はユーザーに帰属しますが、サービス提供に必要な範囲で利用を許諾するものとします。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              6. サービスの変更・停止
            </h2>
            <p>
              運営者は、事前の通知なく本サービスの内容を変更、または提供を停止することがあります。これによりユーザーに生じた損害について、運営者は責任を負いません。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              7. 免責事項
            </h2>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>本サービスは「現状有姿」で提供されます</li>
              <li>データの消失、サービスの中断等により生じた損害について、運営者は責任を負いません</li>
              <li>ユーザー間または第三者とのトラブルについて、運営者は責任を負いません</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              8. 規約の変更
            </h2>
            <p>
              運営者は、必要に応じて本規約を変更することがあります。変更後の規約は、本サービス上に掲載した時点で効力を生じます。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              9. 準拠法・管轄裁判所
            </h2>
            <p>
              本規約は日本法に準拠し、本サービスに関する紛争は東京地方裁判所を第一審の専属的合意管轄裁判所とします。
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

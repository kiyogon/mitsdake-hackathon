/**
 * MemoSortingUI - 雑メモ直接仕分けUI
 * FB-009: プレビュー画面を廃止し、候補を直接仕分けするフローに変更
 */

export interface SortingCandidate {
  id: string;
  kind: "todo" | "note";
  title: string;
  suggested_type?: string;
  due_type?: string;
  status?: "pending" | "applied" | "skipped";
  project_tag_id?: string | null;
}

interface MemoSortingUIProps {
  /** 候補リスト */
  candidates: SortingCandidate[];
  /** 処理中の候補ID */
  processingCandidateId: string | null;
  /** 候補を適用するハンドラ */
  onApply: (candidate: SortingCandidate, action: "task" | "note") => void;
  /** 候補をスキップするハンドラ（メモに戻す） */
  onSkip: (candidate: SortingCandidate) => void;
  /** 候補を忘れるハンドラ */
  onForget?: (candidate: SortingCandidate) => void;
}

export function MemoSortingUI({
  candidates,
  processingCandidateId,
  onApply,
  onSkip,
  onForget,
}: MemoSortingUIProps) {
  if (candidates.length === 0) {
    return null;
  }

  return (
    <div className="flex-1 overflow-auto p-4">
      <div className="mb-3">
        <h2 className="font-bold text-text-primary text-sm">
          仕分け中 ({candidates.length}件)
        </h2>
        <p className="text-xs text-text-secondary mt-1">
          各項目をやること・ノートに振り分けてください
        </p>
      </div>
      <div className="space-y-2">
        {candidates.map((candidate) => {
          const isProcessing = processingCandidateId === candidate.id;
          return (
            <div
              key={candidate.id}
              className="bg-white p-3 rounded-lg border border-divider"
            >
              <div className="flex items-start gap-2 mb-2">
                <span
                  className={`text-xs px-2 py-0.5 rounded flex-shrink-0 ${
                    candidate.kind === "todo"
                      ? "bg-terracotta/15 text-terracotta"
                      : "bg-mustard/15 text-mustard"
                  }`}
                >
                  {candidate.kind === "todo" ? "やること" : "ノート"}
                </span>
                <span className="text-sm text-text-primary">{candidate.title}</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => onApply(candidate, "task")}
                  disabled={isProcessing}
                  className="text-xs px-3 py-1.5 bg-terracotta text-white rounded hover:bg-terracotta/90 disabled:opacity-50"
                >
                  {isProcessing ? "処理中..." : "やること"}
                </button>
                <button
                  onClick={() => onApply(candidate, "note")}
                  disabled={isProcessing}
                  className="text-xs px-3 py-1.5 bg-mustard text-white rounded hover:bg-mustard/90 disabled:opacity-50"
                >
                  ノート
                </button>
                <button
                  onClick={() => onSkip(candidate)}
                  disabled={isProcessing}
                  className="text-xs px-3 py-1.5 bg-surface text-text-secondary rounded hover:bg-gray-200 disabled:opacity-50"
                >
                  戻す
                </button>
                {onForget && (
                  <button
                    onClick={() => onForget(candidate)}
                    disabled={isProcessing}
                    className="text-xs px-3 py-1.5 text-text-secondary hover:text-text-primary disabled:opacity-50"
                  >
                    忘れる
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

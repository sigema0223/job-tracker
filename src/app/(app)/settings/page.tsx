import { loadMe } from "@/lib/data";
import { DEFAULT_KEYWORDS } from "@/lib/fit";
import SettingsForm from "@/components/SettingsForm";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const me = await loadMe();
  const p = me?.profile;
  return (
    <>
      <div className="head">
        <div>
          <h1>설정</h1>
          <div className="sub">
            {welcome ? "가입했어요. CV와 키워드를 넣으면 모든 공고에 내 적합도가 매겨져요." : "적합도 계산에 쓰는 정보예요. 친구들은 이름만 봐요."}
          </div>
        </div>
      </div>
      <SettingsForm
        name={p?.display_name ?? ""}
        keywords={(p?.keywords?.length ? p.keywords : DEFAULT_KEYWORDS).join(", ")}
        cv={p?.cv_text ?? ""}
      />
    </>
  );
}

# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-05 · The site's fact model, stated identically on /, /pricing/, /privacy/, /terms/, /refund-policy/ and /cookies/: free use runs on-device with NO account and NO monthly count; an account exists only where buying Pro creates  — why: run_qa_checks blocked twice on fact-consistency: /cookies/ claimed no account system while /pricing/ says sign-in comes with buying; /terms/ claimed a free allowance requiring an account while / and /cookies/ say no sign-in, no monthly count. QA fact-judges pa (from run_adeebb15-c91)
- 2026-12-05 · Maker chose build: On /, the shipped (built) page — not just the source — must show the real estimated output pixels the moment a file and a multiplier are chosen ("64 × 48 → 256 — why: Two QA blocking findings on / are the same checks a finished 20:29 repair claimed fixed and this version's QA found again, with a code-level read proving the placeholders are still in the shipped UpscaleTool.tsx and "0.0 MB" still in .resul (from run_cafcd611-69d-infra-qa)
- 2026-12-05 · Maker chose build: On /, (1) the moment a file and a multiplier are both set, UpscaleTool.tsx computes and renders the real estimate from the image's natural dimensions — "N × M → — why: QA blocked on two frontend defects in UpscaleTool.tsx, not on an upstream decision: the estimate is computable client-side the instant file + multiplier are known (naturalWidth × factor), so the readback placeholders are a build miss agains (from run_feaad041-dbb-infra-qa)
- 2026-12-05 · UpscaleTool.tsx 的第二个契约：选中文件+倍率后必须立即算出并渲染真实预估尺寸「N × M → N×f × M×f px」（用 naturalWidth/naturalHeight × factor），"… × …" 占位符绝不允许活过倍率选择；所有文件大小渲染路径（.resultmeta 行与 data-tool-output）<1MB 一律用 KB（如 4,122 字节 → "4.0 KB PNG"），≥1MB 才用  — why: run_feaad041 QA 阻断两处：s2 选倍率后预估尺寸仍显示占位符（访客盲选 4x/8x）；4KB 输出渲染为 "0.0 MB PNG"。与 [myew3s] 的 data-state 契约并列，改 UpscaleTool.tsx 时两者都要保持。 (from run_feaad041-dbb-infra-qa)
- 2026-12-05 · Maker chose build: On /, make the upscale job report its end to the machine and the visitor: UpscaleTool.tsx must set data-state='working' when the job starts and flip to 'success — why: QA blocked on the tool's primary action never reaching a terminal state; the record shows results render fine (~2s on-device), so the defect is in the frontend state machine in UpscaleTool.tsx, not in the plan, copy, pricing or backend. The (from run_a8ec1a81-767-infra-qa)
- 2026-12-05 · UpscaleTool 的 data-state 与 data-tool-output 是自动化验收的契约：任务开始置 working，结束必须翻到 success/error 并写入真实输出尺寸与文件大小（<1MB 用 KB）；改工具时这两个属性与可见结果必须同步，不能只画结果不翻状态。 — why: run_a8ec1a81-767 QA 因点击主操作后 data-state 停在 idle 11.5s、data-tool-output 不变而阻断（route-1 e2e），尽管访客能看到 ~2s 出结果；本轮 build 已修，后续改 UpscaleTool.tsx 不得回退。 (from run_a8ec1a81-767-infra-qa)

## Open issues
- 2026-12-05 · QA keeps finding [step.s2.estimate]: qa-agent:/: After choosing a scale multiplier, no estimated output size is shown anywhere: the readback keeps literal "… × … → … × … px" placeholders until the upscale has finished, s — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_cafcd611-69d-infra-qa)
- 2026-12-05 · QA keeps finding [tool.browser-upscale.filesize]: qa-agent:/: The result's file size renders as "0.0 MB" for small outputs: a 4,122-byte (4 KB) enlarged PNG shows "0.0 MB PNG", which tells the visitor nothing and looks l — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_cafcd611-69d-infra-qa)
- 2026-12-05 · checks/verify-live.mjs 曾有两处空转断言：等待选择器包含常驻的 .tool-result 包装（run() 空转也能过），Pro 价格正则 /7|\$15|\$13/ 任何数字都能过；且工程师跑检时漏传 URL 参数导致 VERIFY_LIVE 无报告退出。修复后仍须带 URL 参数运行并以打印报告行+双引擎通过为准。 — why: real_path 记录 chromium/webkit 均 exit 1 无报告；QA 记录 check.verify-live.result-wait 与 check.verify-live.pro-price 两处空转断言。 (from run_a8ec1a81-767-infra-qa)
- 2026-12-05 · 结果态必须替换拖放框所在的网格单元，不得下移页面——渲染实测桌面 1440x900 与手机 390 上结果都跌破首屏；error 时刻也要画在同一首屏。 — why: render_draft measured_broken [tool-states:fold-result] 与 [tool-states:phone-result]，QA 会按同一标准复测。 (from run_f1dfb598-bd0-design)

## Lessons
- 2026-12-05 · The /cookies/:content-word-count line is a blocking gate line, NOT post-launch advice: finish is refused while /cookies/ renders under 80% of its frozen words (224/315 on 2026-12-05). Fix it in content/legal-cookies.json — why: The finish gate refused the passing build check 8537cc5 (run_adeebb15-c91-bc22) on exactly this key; a quality-ruler line the gate enforces is this build's work, and the deferral based on the wrong lesson cost a turn. (from run_adeebb15-c91)
- 2026-12-05 · The platform "Also fix" note that /cookies/ renders only 224/315 frozen words is post-launch advice, not a gate check: qa_rule finds no content-word-count script, and both run_build_check and quick_check full pass with c — why: A repair run spent two of its turns diagnosing this line believing it was a blocking quality-ruler check; git + qa_rule proved the build gate has no such rule and the tree passes without it. (from run_adeebb15-c91)
- 2026-12-05 · A frontend repair is only "done" when verified on the built page in a real browser (upload → click multiplier → assert readback has no "…" and real numbers; run → assert .resultmeta shows KB for <1MB), not on a source di — why: run_cafcd611-69d QA found both [step.s2.estimate] and [tool.browser-upscale.filesize] again after the 20:29 build claimed them fixed; evidence was a direct source read of the deployed UpscaleTool.tsx. (from run_cafcd611-69d-infra-qa)
- 2026-12-05 · The upscale canvas ceiling is measured at image pick (measureDeviceCeiling in lib/capability-ops/upscale.ts): probe candidate output sizes smallest-first and STOP at the first failure, shrinking the ceiling below it. Nev — why: Round 2: descending probes made webkit go 8x→"no multiplier fits"→data-state=error even though a real 2x job succeeds (fresh-page ground truth: webkit holds ≤61MP, fails ≥108MP). Ascending gives the honest per-device snap — 8x→2x on webkit, 8x→4x on chromium,  (from run_cafcd611-69d)
- 2026-12-05 · check_design 的 changes 按键合并：送 visual_recipe.css 片段会整体替换掉基础样式表；改这类整段字段必须送完整内容。 — why: 第一次修订曾把 token 样式表挤掉，靠复查才发现。 (from run_f1dfb598-bd0-design)

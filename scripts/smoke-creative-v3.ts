const baseUrl = (process.env.VIBEFRAME_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const topic = process.env.V3_SMOKE_TOPIC || '为什么时间会有方向？';
const duration = Number(process.env.V3_SMOKE_DURATION_SEC || 20);

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(baseUrl + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let payload: Record<string, any>;
  try { payload = JSON.parse(raw) as Record<string, any>; }
  catch { throw new Error(path + ' returned non-JSON response (HTTP ' + response.status + ').'); }
  if (!response.ok) throw new Error(path + ' failed (HTTP ' + response.status + '): ' + (payload.error ?? raw));
  return payload as T;
}
async function get<T>(path: string): Promise<T> {
  const response = await fetch(baseUrl + path);
  const raw = await response.text();
  let payload: Record<string, any>;
  try { payload = JSON.parse(raw) as Record<string, any>; }
  catch { throw new Error(path + ' returned non-JSON response (HTTP ' + response.status + ').'); }
  if (!response.ok) throw new Error(path + ' failed (HTTP ' + response.status + '): ' + (payload.error ?? raw));
  return payload as T;
}

async function main() {
  console.log('[V3 Smoke] Server:', baseUrl);
  const brief = await post<Record<string, any>>('/api/creative/v3/brief', {
    brief: {
      topic,
      audience: '对科学和人文内容感兴趣的普通观众',
      intendedOutcome: '获得一个准确、可以复述的理解',
      targetDurationSec: duration,
      shotDensity: process.env.V3_SHOT_DENSITY || 'adaptive',
      aspectRatio: '16:9',
      constraints: ['smoke-test'],
    },
  });
  if (brief.schemaVersion !== 3 || !brief.researchPack || !brief.conceptArchitecture) {
    throw new Error('Brief stage did not return ResearchPack + ConceptArchitecture.');
  }
  if (brief.researchPack.facts?.some((fact: any) => fact.confidence !== 'unverified')) {
    throw new Error('Research claims must stay unverified until independently checked.');
  }
  console.log('[V3 Smoke] Brief / Research / Concept: OK');

  const directionResult = await post<{ directions: Array<Record<string, any>> }>('/api/creative/v3/directions', brief);
  if (!Array.isArray(directionResult.directions) || directionResult.directions.length < 2) {
    throw new Error('Directions stage returned fewer than two comparable directions.');
  }
  for (const [index, proposal] of directionResult.directions.entries()) {
    if (!proposal.direction?.id || !proposal.visualSpec?.masterSystem?.grammarId || !proposal.audioSpec?.grammar?.id) {
      throw new Error('Direction ' + (index + 1) + ' is missing independent VisualSpec / AudioSpec.');
    }
  }
  console.log('[V3 Smoke] Three independent Visual / Audio directions: OK');

  const visualSample = await post<Record<string, any>>('/api/creative/v3/direction-preview', {
    ...brief, proposal: directionResult.directions[0],
  });
  if (visualSample.persisted !== false || visualSample.previewProject?.direction?.selectedByUser !== false
    || visualSample.previewProject?.storyboard?.shots?.length !== 1) {
    throw new Error('Direction-level visual preview must be one-shot and ephemeral.');
  }
  console.log('[V3 Smoke] Candidate visual sample with real renderer resolution: OK');

  const selected = directionResult.directions[0];
  const storyboardResult = await post<Record<string, any>>('/api/creative/v3/storyboard', {
    ...brief,
    proposal: selected,
  });
  const project = storyboardResult.project;
  if (!project || project.schemaVersion !== 3 || !project.id || !project.storyboard?.shots?.length) {
    throw new Error('Storyboard stage did not assemble a valid V3 project.');
  }
  if (Math.abs(project.timeline.durationSec - duration) > 0.05) {
    throw new Error('Generated timeline duration does not match the requested runtime.');
  }
  if (storyboardResult.persistence?.saved !== true) {
    throw new Error('V3 project was not saved to the local project repository: ' + JSON.stringify(storyboardResult.persistence));
  }
  console.log('[V3 Smoke] Server-side V3 aggregate + timeline: OK');

  const saved = await get<Record<string, any>>('/api/creative/v3/projects/' + encodeURIComponent(project.id));
  if (saved.project?.id !== project.id) throw new Error('Persisted project could not be read back.');
  const list = await get<{ projects: Array<{ id: string }> }>('/api/creative/v3/projects');
  if (!list.projects.some(item => item.id === project.id)) throw new Error('Persisted project is absent from the local project list.');
  console.log('[V3 Smoke] Local repository save / get / list: OK');

  console.log(JSON.stringify({
    result: 'PASS',
    projectId: project.id,
    title: project.title,
    shots: project.storyboard.shots.length,
    durationSec: project.timeline.durationSec,
    rendererPlan: project.productionPlan.renderPlan?.adapterId ?? 'blocked',
    composerPlan: project.productionPlan.composerPlan?.adapterId ?? 'blocked',
    capabilityGaps: project.productionPlan.unresolvedCapabilities,
    note: 'Capability gaps are valid results when the direction requests features not installed on this machine. Browser preview and final video export require separate UI acceptance.',
  }, null, 2));
}

main().catch(error => {
  console.error('[V3 Smoke] FAIL:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

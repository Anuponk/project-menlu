// Catalogue stage of the SQL fixtures generated for disposable PostgreSQL.
// The ledger-sql job (canonical-ledger.yml) replays an explicit list of migrations and
// applies these fixtures where the server knows catalogue revision 4 (880 quests). The
// migration of Chapter II (#1175, revision 5) is not in that list: workflows are frozen
// until #1039. Without a flag the generators therefore emit the fixtures of the stage
// the job has reached, unchanged; `--catalogue-revision 5` emits those of the published
// catalogue, to run after 20261204190000_chapter_ii_publication_1175.sql.
import history from '../content/catalogue/access-origins.json' with {type:'json'};
import {revisionQuests} from './publish-expansion.mjs';

export const LEDGER_SQL_CATALOGUE_REVISION=4;
export function stageRevision(argv=process.argv){
 const index=argv.indexOf('--catalogue-revision');
 const revision=index<0?LEDGER_SQL_CATALOGUE_REVISION:Number(argv[index+1]);
 if(!history.catalogues.some(entry=>entry.revision===revision))throw Error('Unknown catalogue revision');
 return revision;
}
export function stageRevisions(revision){return history.catalogues.map(entry=>entry.revision).filter(r=>r<=revision)}
// #1266: revision 6 extends revision 5 with whole chapters instead of listing its quests.
export function stageQuestIds(revision){return new Set(revisionQuests(history,revision).map(q=>q.id))}
// Quests a revision added to the one before it.
export function stageNewQuestIds(revision){
 const before=history.catalogues.filter(entry=>entry.revision<revision).at(-1);
 const known=new Set(before?revisionQuests(history,before.revision).map(q=>q.id):[]);
 return new Set([...stageQuestIds(revision)].filter(id=>!known.has(id)));
}

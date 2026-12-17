import { SHARD as s000 } from "./phrases/000";
import { SHARD as s001 } from "./phrases/001";
import { SHARD as s002 } from "./phrases/002";
import { SHARD as s003 } from "./phrases/003";
import { SHARD as s004 } from "./phrases/004";
import { SHARD as s005 } from "./phrases/005";
import { SHARD as s006 } from "./phrases/006";
import { SHARD as s007 } from "./phrases/007";
import { SHARD as s008 } from "./phrases/008";
import { SHARD as s009 } from "./phrases/009";
import { SHARD as s010 } from "./phrases/010";
import { SHARD as s011 } from "./phrases/011";
import { SHARD as s012 } from "./phrases/012";
import { SHARD as s013 } from "./phrases/013";
import { SHARD as s014 } from "./phrases/014";
import { SHARD as s015 } from "./phrases/015";
import { SHARD as s016 } from "./phrases/016";
import { SHARD as s017 } from "./phrases/017";
import { SHARD as s018 } from "./phrases/018";
import { SHARD as s019 } from "./phrases/019";
import { SHARD as s020 } from "./phrases/020";
import { SHARD as s021 } from "./phrases/021";
import { SHARD as s022 } from "./phrases/022";
import { SHARD as s023 } from "./phrases/023";

/**
 * Every sentence the greeting templates can write, frozen. A version 2 link
 * (payload.ts) says "sentence 12" instead of spelling it out, which keeps
 * links short; the sender's own words always travel in full.
 *
 * The table is kept in shards of SHARD_SIZE (phrases/000.ts, 001.ts, …), so a
 * greeting link fetches only the few shards its sentences are in
 * (payload.ts); this file puts them back together for the sender and the tests.
 *
 * APPEND ONLY. Never reorder, edit or remove an entry: links already sent
 * point at these positions forever. A new or reworded template sentence goes
 * at the end of the last shard, in a new one once that holds SHARD_SIZE
 * (phrases.test.ts fails until it's there). An old sentence that is
 * no longer used simply stays.
 */
export { SHARD_SIZE } from "./phrases/size";

export const PHRASES: readonly string[] = [...s000, ...s001, ...s002, ...s003, ...s004, ...s005, ...s006, ...s007, ...s008, ...s009, ...s010, ...s011, ...s012, ...s013, ...s014, ...s015, ...s016, ...s017, ...s018, ...s019, ...s020, ...s021, ...s022, ...s023];

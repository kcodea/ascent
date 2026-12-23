/** Lieutenant Thane's Clang (R-THANE-CLANG-01): what the beat clocks need to know, with nothing drawn behind it. */
/** The one card this belongs to. */
export const THANE_ID = 'dw_thane';
/** The longest a first strike can take (the farthest ally of a full row) plus a first look at the number, in ms at 1x: how long a
 *  beat that is nothing but his swing holds. Each further swing adds `CLANG.gap`. */
export const CLANG_READ_MS = 540 + 120;

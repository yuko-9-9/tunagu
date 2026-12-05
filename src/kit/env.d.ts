// 共通の部品（src/kit）の型の確かめだけで使う決まり（tsconfig.kit.json。画面には出さない）
//   型を書いていない値（any）から Object.values・Object.entries で取り出したものも any にする（ふつうは unknown になる）。
//   型のある値（Record<string, Kind> など）は、ふだんどおりの型になる。noImplicitAny を強めて any がなくなったら消す
interface ObjectConstructor {
  values<T>(o: T & (0 extends 1 & T ? unknown : never)): any[];
  entries<T>(o: T & (0 extends 1 & T ? unknown : never)): [string, any][];
}

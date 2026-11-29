declare module "*.css";
declare module "*.scss";

declare module "*.jsonl?raw" {
    const source: string;
    export default source;
}

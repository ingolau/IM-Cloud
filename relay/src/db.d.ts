export interface Task {
    id: string;
    consumerPubkey: string;
    modelId: string;
    prompt?: string;
    parameters?: any;
    bounty: number;
    status: "Pending" | "Assigned" | "Completed" | "Failed";
    providerPubkey?: string;
    resultUri?: string;
    proof?: string;
    createdAt: number;
}
declare class Database {
    private tasks;
    private providers;
    createTask(task: Task): void;
    getTask(id: string): Task | undefined;
    updateTask(id: string, updates: Partial<Task>): void;
    getPendingTasks(minBounty?: number): Task[];
    registerProvider(pubkey: string, data: any): void;
    getProvider(pubkey: string): any;
}
export declare const db: Database;
export {};
//# sourceMappingURL=db.d.ts.map
/** Messages of the workflow run. */
export class WorkflowLog {
    /** An annotation on the run. The run goes on. */
    public static warning(message: string): void {
        // A line break would end the workflow command.
        const data = message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

        console.log(`::warning::${data}`);
    }
}

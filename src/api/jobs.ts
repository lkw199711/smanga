import { ajax } from './index';

export function supportsClearingWaitingJobs(response: {
	canClearWaiting?: boolean;
	list?: { canRemove?: boolean }[];
}) {
	// Older backends that expose canRemove already have a pending-only clear operation.
	return response.canClearWaiting ?? (response.list?.some(job => job.canRemove === true) ?? false);
}

const jobsApi = {
	async delete(jobId: number) {
		const res = ajax.delete(`task/${jobId}`);

		return (await res).data;
	},

	/**
	 * @description: 批量删除任务
	 * @param {number[]} jobIds
	 * @return {*}
	 */
	async batch_delete(jobIds: number[]) {
		const res = ajax.delete(`task/${jobIds.join(',')}/batch`, {
			data: jobIds
		});

		return (await res).data;
	},

	async clear() {
		return (await ajax.delete('task')).data;
	},

	async failed() {
		return (await ajax.get('task/failed')).data;
	},

	async retry(jobId: number | string) {
		return (await ajax.post(`task/failed/${jobId}/retry`)).data;
	},

	async get() {
		const res = ajax.get('task');

		return (await res).data;
	},
};

export default jobsApi;

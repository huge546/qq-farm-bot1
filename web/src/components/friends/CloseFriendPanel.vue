<script setup lang="ts">
/**
 * 密友（CloseFriendService）面板。
 *
 * 数据：密友列表 / 收到的申请 / 可建立关系的好友 / 互动记录 / 每周额度。
 * 写操作：申请、接受、拒绝、解除、改称谓、领取互动奖励、互动记录已读。
 * 协议与字段语义来自 404 仓库 2026-12-05 抓包，关系类型与称谓选项由后端下发。
 */
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useAccountStore } from '@/stores/account'
import { useCloseFriendStore } from '@/stores/close-friend'
import { useToastStore } from '@/stores/toast'

const accountStore = useAccountStore()
const store = useCloseFriendStore()
const toast = useToastStore()

const { currentAccountId, currentAccount } = storeToRefs(accountStore)
const { overview, options, loading, error } = storeToRefs(store)

const accountRunning = computed(() => Boolean(currentAccount.value?.running))

type SectionKey = 'friends' | 'applications' | 'candidates' | 'interactions'
const section = ref<SectionKey>('friends')

const friends = computed<any[]>(() => overview.value?.friends?.friends ?? [])
const applications = computed<any[]>(() => overview.value?.applications?.applications ?? [])
const candidates = computed<any[]>(() => overview.value?.candidates?.candidates ?? [])
const interactions = computed<any[]>(() => overview.value?.interactions?.interactions ?? [])
const weeklies = computed<any[]>(() => overview.value?.weeklies ?? [])
const unreadApplications = computed(() => Number(overview.value?.applications?.unreadCount || 0))

const sections = computed(() => [
  { key: 'friends' as SectionKey, label: '密友', count: friends.value.length },
  { key: 'applications' as SectionKey, label: '申请', count: unreadApplications.value || applications.value.length },
  { key: 'candidates' as SectionKey, label: '推荐', count: candidates.value.length },
  { key: 'interactions' as SectionKey, label: '互助', count: interactions.value.length },
])

const busyKey = ref('')
const avatarErrors = ref<Set<string>>(new Set())
const claimedKeys = ref<Set<string>>(new Set())
const remarkEditing = ref<{ gid: string, value: string, relationType: number } | null>(null)
const applyRelation = ref<Record<string, number>>({})

function relationLabel(type: number, fallback = '') {
  const found = options.value?.relations?.find(item => Number(item.type) === Number(type))
  return found?.name || fallback || `${type}号关系`
}

function relationName(item: any) {
  return relationLabel(Number(item?.relationType || 0), String(item?.relationTypeName || ''))
}

function remarkOptionsOf(relationType: number) {
  const group = options.value?.remarks?.find(item => Number(item.relationType) === Number(relationType))
  return (group?.options || []).map(value => ({ label: value, value }))
}

function weeklyFor(gid: string) {
  return weeklies.value.find(item => String(item.gid) === String(gid)) || null
}

function intimacyTotal(friend: any) {
  const intimacy = Number(friend?.intimacy) || 0
  const next = Number(friend?.intimacyNext) || 0
  return next > 0 ? intimacy + next : intimacy
}

function intimacyPercent(friend: any) {
  const total = intimacyTotal(friend)
  return total > 0 ? Math.min(100, Math.round(((Number(friend?.intimacy) || 0) / total) * 100)) : 0
}

function interactionKey(item: any) {
  return `${item?.gid || ''}:${item?.createdAt || 0}`
}

function markAvatarError(gid: string) {
  avatarErrors.value = new Set(avatarErrors.value).add(String(gid))
}

function formatTime(value: number) {
  const ts = Number(value) || 0
  if (!ts)
    return '-'
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

async function runAction(key: string, action: () => Promise<any>, successText: string) {
  if (busyKey.value)
    return
  busyKey.value = key
  try {
    await action()
    toast.success(successText)
  }
  catch (cause: any) {
    toast.error(String(cause?.response?.data?.error || cause?.message || '操作失败'))
  }
  finally {
    busyKey.value = ''
  }
}

function refresh(force = true) {
  const id = String(currentAccountId.value || '')
  if (!id)
    return
  store.fetchOverview(id, force)
}

function applyCandidate(gid: string) {
  const type = Number(applyRelation.value[gid] || 1)
  runAction(`apply:${gid}`, () => store.apply(gid, type), `已发送「${relationLabel(type)}」关系申请`)
}

function acceptApplication(gid: string) {
  runAction(`accept:${gid}`, () => store.accept(gid), '已接受密友申请')
}

function rejectApplication(gid: string) {
  runAction(`reject:${gid}`, () => store.reject(gid), '已拒绝密友申请')
}

function dissolveFriend(gid: string) {
  runAction(`dissolve:${gid}`, () => store.dissolve(gid), '已解除密友关系')
}

function openRemark(friend: any) {
  const relationType = Number(friend?.relationType || 1)
  const allowed = remarkOptionsOf(relationType)
  remarkEditing.value = {
    gid: String(friend.gid),
    relationType,
    value: String(friend.remark || allowed[0]?.value || ''),
  }
}

function saveRemark() {
  const editing = remarkEditing.value
  if (!editing)
    return
  const remark = String(editing.value || '').trim()
  const allowed = remarkOptionsOf(editing.relationType).map(item => String(item.value))
  if (!remark || (allowed.length && !allowed.includes(remark))) {
    toast.error('请选择该关系允许的称谓')
    return
  }
  runAction(`remark:${editing.gid}`, async () => {
    await store.setRemark(editing.gid, remark)
    remarkEditing.value = null
  }, `称谓已改为「${remark}」`)
}

function claimReward(item: any) {
  const key = interactionKey(item)
  if (claimedKeys.value.has(key))
    return
  runAction(`claim:${key}`, async () => {
    await store.claimReward(String(item.gid), Number(item.eventType) || 1)
    claimedKeys.value = new Set(claimedKeys.value).add(key)
  }, '已领取密友奖励')
}

function markInteractionsViewed() {
  const page = Number(overview.value?.interactions?.page || 1) || 1
  runAction('viewed', () => store.markInteractionsViewed(page), '互动记录已标记已读')
}

function load() {
  const id = String(currentAccountId.value || '')
  if (!id || !accountRunning.value)
    return
  store.fetchOptions()
  store.fetchOverview(id, false)
}

onMounted(load)
watch(() => [String(currentAccountId.value || ''), accountRunning.value], load)
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 border farm-card rounded-2xl border-amber-200 bg-white p-4 shadow-md dark:border-amber-700/50 dark:bg-gray-800 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <div class="flex items-center gap-2">
          <span class="i-carbon-favorite text-lg text-pink-500" />
          <h3 class="text-lg text-gray-700 font-semibold dark:text-gray-200">
            密友
          </h3>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            每周亲密值上限 {{ overview?.weeklyLimit || 500 }}
          </span>
        </div>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          亲密等级奖励需要在「互助」里逐条领取；称谓按关系类型固定可选。
        </p>
      </div>
      <div class="flex shrink-0 gap-2">
        <BaseButton variant="secondary" size="sm" :loading="loading" @click="refresh(true)">
          刷新
        </BaseButton>
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-for="item in sections"
        :key="item.key"
        size="sm"
        :variant="section === item.key ? 'primary' : 'secondary'"
        @click="section = item.key"
      >
        {{ item.label }}
        <span class="ml-1 text-xs opacity-70">({{ item.count }})</span>
      </BaseButton>
    </div>

    <div v-if="!accountRunning" class="rounded-2xl border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
      <EmptyState title="账号未运行" description="启动账号后读取密友数据" icon="i-carbon-connection-signal-off" />
    </div>

    <div v-else-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-700/50 dark:bg-red-900/20 dark:text-red-300">
      {{ error }}
      <BaseButton variant="text" size="sm" @click="refresh(true)">
        重试
      </BaseButton>
    </div>

    <div v-else-if="loading && !overview" class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
      正在读取密友数据…
    </div>

    <template v-else>
      <!-- 密友列表 -->
      <div v-if="section === 'friends'" class="space-y-3">
        <div v-if="overview?.friendsError" class="text-sm text-amber-600 dark:text-amber-400">
          密友列表读取失败：{{ overview.friendsError }}
        </div>
        <div v-if="!friends.length" class="rounded-2xl border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
          <EmptyState title="还没有密友" description="在「推荐」里向好友发送密友申请" icon="i-carbon-favorite" />
        </div>
        <div
          v-for="friend in friends"
          :key="friend.gid"
          class="border farm-card rounded-2xl border-amber-200 bg-white p-4 shadow-sm dark:border-amber-700/50 dark:bg-gray-800"
        >
          <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div class="flex min-w-0 flex-1 items-start gap-3">
              <div class="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <img
                  v-if="friend.avatarUrl && !avatarErrors.has(String(friend.gid))"
                  :src="friend.avatarUrl"
                  class="h-full w-full object-cover"
                  alt=""
                  @error="markAvatarError(String(friend.gid))"
                >
                <div v-else class="h-full w-full flex items-center justify-center text-gray-400">
                  <span class="i-carbon-user-avatar text-2xl" />
                </div>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="truncate text-sm text-gray-700 font-semibold dark:text-gray-200">{{ friend.name || friend.gid }}</span>
                  <span class="rounded-full bg-pink-50 px-2 py-0.5 text-xs text-pink-600 dark:bg-pink-900/30 dark:text-pink-300">
                    {{ friend.remark || relationName(friend) }} Lv{{ friend.relationLevel || 1 }}
                  </span>
                  <span class="text-xs text-gray-400">Lv{{ friend.level || 0 }}</span>
                </div>
                <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                  <div class="h-full rounded-full bg-pink-400" :style="{ width: `${intimacyPercent(friend)}%` }" />
                </div>
                <div class="mt-1 flex flex-wrap gap-x-3 text-xs text-gray-500 dark:text-gray-400">
                  <span>亲密 {{ friend.intimacy || 0 }}/{{ intimacyTotal(friend) }}</span>
                  <span>密友 {{ friend.stats?.days || 0 }} 天</span>
                  <span>摘取 {{ friend.stats?.stolenCrops || 0 }}</span>
                  <span>打理 {{ friend.stats?.farmTended || 0 }}</span>
                  <span>互动 {{ friend.stats?.itemInteractions || 0 }}</span>
                  <span v-if="weeklyFor(friend.gid)">
                    本周剩余 {{ weeklyFor(friend.gid).remaining }}/{{ weeklyFor(friend.gid).limit }}
                  </span>
                </div>
                <div v-if="remarkEditing && remarkEditing.gid === String(friend.gid)" class="mt-2 flex flex-wrap items-center gap-2">
                  <BaseSelect
                    v-model="remarkEditing.value"
                    class="w-40"
                    :options="remarkOptionsOf(remarkEditing.relationType)"
                    placeholder="选择称谓"
                  />
                  <BaseButton size="sm" variant="primary" :loading="busyKey === `remark:${friend.gid}`" @click="saveRemark">
                    保存
                  </BaseButton>
                  <BaseButton size="sm" variant="secondary" @click="remarkEditing = null">
                    取消
                  </BaseButton>
                </div>
              </div>
            </div>
            <div class="flex shrink-0 gap-2">
              <BaseButton size="sm" variant="secondary" @click="openRemark(friend)">
                改称谓
              </BaseButton>
              <BaseButton
                size="sm"
                variant="danger"
                :loading="busyKey === `dissolve:${friend.gid}`"
                @click="dissolveFriend(String(friend.gid))"
              >
                解除
              </BaseButton>
            </div>
          </div>
        </div>
      </div>

      <!-- 收到的申请 -->
      <div v-else-if="section === 'applications'" class="space-y-3">
        <div v-if="overview?.applicationsError" class="text-sm text-amber-600 dark:text-amber-400">
          申请读取失败：{{ overview.applicationsError }}
        </div>
        <div v-if="!applications.length" class="rounded-2xl border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
          <EmptyState title="没有待处理申请" description="好友发来的密友申请会出现在这里" icon="i-carbon-user-follow" />
        </div>
        <div
          v-for="item in applications"
          :key="`${item.gid}:${item.createdAt}`"
          class="flex flex-col gap-3 border farm-card rounded-2xl border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 lg:flex-row lg:items-center lg:justify-between"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm text-gray-700 font-semibold dark:text-gray-200">{{ item.name || item.gid }}</span>
              <span class="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
                {{ relationName(item) }}
              </span>
              <span v-if="item.unread" class="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white">未读</span>
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ formatTime(item.createdAt) }}
            </div>
          </div>
          <div class="flex shrink-0 gap-2">
            <BaseButton size="sm" variant="primary" :loading="busyKey === `accept:${item.gid}`" @click="acceptApplication(String(item.gid))">
              接受
            </BaseButton>
            <BaseButton size="sm" variant="secondary" :loading="busyKey === `reject:${item.gid}`" @click="rejectApplication(String(item.gid))">
              拒绝
            </BaseButton>
          </div>
        </div>
      </div>

      <!-- 推荐好友 -->
      <div v-else-if="section === 'candidates'" class="space-y-3">
        <div v-if="overview?.candidatesError" class="text-sm text-amber-600 dark:text-amber-400">
          推荐读取失败：{{ overview.candidatesError }}
        </div>
        <div v-if="!candidates.length" class="rounded-2xl border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
          <EmptyState title="没有可推荐的好友" description="先把好友加进好友列表，再回来看看" icon="i-carbon-user-multiple" />
        </div>
        <div
          v-for="item in candidates"
          :key="item.gid"
          class="flex flex-col gap-3 border farm-card rounded-2xl border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 lg:flex-row lg:items-center lg:justify-between"
        >
          <div class="min-w-0">
            <div class="text-sm text-gray-700 font-semibold dark:text-gray-200">{{ item.name || item.gid }}</div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Lv{{ item.level || 0 }} · 亲密度 {{ item.intimacy || 0 }}
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <BaseSelect
              v-model="applyRelation[String(item.gid)]"
              class="w-32"
              :options="(options?.relations || []).map(rel => ({ label: `${rel.name}${rel.maxCount ? ` (${rel.maxCount}人)` : ''}`, value: rel.type }))"
              placeholder="关系"
            />
            <BaseButton size="sm" variant="primary" :loading="busyKey === `apply:${item.gid}`" @click="applyCandidate(String(item.gid))">
              申请
            </BaseButton>
          </div>
        </div>
      </div>

      <!-- 互助记录 -->
      <div v-else class="space-y-3">
        <div class="flex items-center justify-between">
          <div class="text-sm text-gray-500 dark:text-gray-400">
            未读 {{ overview?.interactions?.unread || 0 }} 条
          </div>
          <BaseButton size="sm" variant="secondary" :loading="busyKey === 'viewed'" @click="markInteractionsViewed">
            标记已读
          </BaseButton>
        </div>
        <div v-if="overview?.interactionsError" class="text-sm text-amber-600 dark:text-amber-400">
          互动记录读取失败：{{ overview.interactionsError }}
        </div>
        <div v-if="!interactions.length" class="rounded-2xl border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
          <EmptyState title="还没有互动记录" description="和密友互偷、互打理、互用道具后会出现在这里" icon="i-carbon-notebook" />
        </div>
        <div
          v-for="item in interactions"
          :key="interactionKey(item)"
          class="flex flex-col gap-3 border farm-card rounded-2xl border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 lg:flex-row lg:items-center lg:justify-between"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm text-gray-700 font-semibold dark:text-gray-200">{{ item.name || item.gid }}</span>
              <span class="rounded-full bg-pink-50 px-2 py-0.5 text-xs text-pink-600 dark:bg-pink-900/30 dark:text-pink-300">
                {{ item.eventLabel || '亲密度变化' }}
              </span>
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ item.remark || item.relationTypeName || relationName(item) }} Lv{{ item.relationLevel || 1 }} · 亲密 {{ item.intimacy || 0 }} · {{ formatTime(item.createdAt) }}
            </div>
          </div>
          <BaseButton
            size="sm"
            :variant="claimedKeys.has(interactionKey(item)) ? 'secondary' : 'primary'"
            :disabled="claimedKeys.has(interactionKey(item))"
            :loading="busyKey === `claim:${interactionKey(item)}`"
            @click="claimReward(item)"
          >
            {{ claimedKeys.has(interactionKey(item)) ? '已领取' : '领奖' }}
          </BaseButton>
        </div>
      </div>
    </template>
  </div>
</template>

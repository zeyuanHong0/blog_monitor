import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DailyStat } from '@/aggregate/entities/daily-stat.entity';
import { PageView } from '@/collect/entities/page-view.entity';
import { Performance } from '@/collect/entities/performance.entity';
import { MonitorError } from '@/collect/entities/error.entity';
import { Heartbeat } from '@/heartbeat/entities/heartbeat.entity';
import { IpRegion } from '@/ip-region/entities/ip-region.entity';
import { DashboardQueryDto } from './dto/query.dto';
import dayjs from '@/common/dayjs.config';
import {
  ADMIN_URL,
  errorGroupKey,
  externalReferrer,
  getDateKeys,
  getErrorStatus,
  isAdminUrl,
  isExpectedError,
  normalizeUrl,
  type Scope,
} from './dashboard-data';

interface UserAgentDistribution {
  browserDistribution: { name: string; value: number }[];
  deviceDistribution: { name: string; value: number }[];
}

type ErrorTrendItem = Pick<
  DailyStat,
  | 'date'
  | 'jsErrorCount'
  | 'promiseErrorCount'
  | 'resourceErrorCount'
  | 'ajaxErrorCount'
  | 'networkErrorCount'
  | 'otherErrorCount'
>;

type HourlyErrorTrendRow = {
  hour: string;
  count: string;
  errorType: string;
};

type ErrorListRow = {
  id: string;
  message: string;
  errorType: string;
  lastSeen: string;
};

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(DailyStat)
    private dailyStatRepository: Repository<DailyStat>,
    @InjectRepository(PageView)
    private pageViewRepository: Repository<PageView>,
    @InjectRepository(Performance)
    private performanceRepository: Repository<Performance>,
    @InjectRepository(MonitorError)
    private errorRepository: Repository<MonitorError>,
    @InjectRepository(Heartbeat)
    private heartbeatRepository: Repository<Heartbeat>,
    @InjectRepository(IpRegion)
    private ipRegionRepository: Repository<IpRegion>,
  ) {}

  private getDateRange(query: DashboardQueryDto): {
    start: string;
    end: string;
  } {
    const end = query.endDate
      ? dayjs(query.endDate).format('YYYY-MM-DD')
      : dayjs().format('YYYY-MM-DD');
    const start = query.startDate
      ? dayjs(query.startDate).format('YYYY-MM-DD')
      : dayjs().subtract(6, 'day').format('YYYY-MM-DD');
    return { start, end };
  }

  private handleUserAgent(userAgentList: string[]): UserAgentDistribution {
    // UA 格式："Chrome 148.0.0.0 | macOS 10.15.7 | Desktop"
    const browserCount: Record<string, number> = {};
    const deviceCount: Record<string, number> = {};

    for (const ua of userAgentList) {
      if (!ua) continue;
      const parts = ua.split('|').map((p) => p.trim());
      const browser = parts[0]?.split(' ')[0] ?? '其他';
      const device = parts[2] ?? 'Desktop';
      browserCount[browser] = (browserCount[browser] ?? 0) + 1;
      deviceCount[device] = (deviceCount[device] ?? 0) + 1;
    }

    return {
      browserDistribution: Object.entries(browserCount)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
      deviceDistribution: Object.entries(deviceCount)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
    };
  }

  // 处理趋势数据格式，转化成前端图表需要的格式
  private handleTrendData(trendData: DailyStat[]) {
    const dateList = trendData.map((item) => item.date);
    const pvData = { name: 'PV', data: trendData.map((item) => item.pv) };
    const uvData = { name: 'UV', data: trendData.map((item) => item.uv) };
    const errorCountData = {
      name: '错误数',
      data: trendData.map((item) => item.errorCount),
    };
    return {
      dateList,
      pvData,
      uvData,
      errorCountData,
    };
  }

  private async calculateUptime(hours: number): Promise<number | null> {
    const since = dayjs().subtract(hours, 'hour').toDate();

    const result = await this.heartbeatRepository
      .createQueryBuilder('hb')
      .select('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN hb.isUp = 1 THEN 1 ELSE 0 END)', 'up')
      .where('hb.checkTime >= :since', { since })
      .getRawOne<{ total: string; up: string }>();

    const total = Number(result?.total ?? 0);
    const up = Number(result?.up ?? 0);

    if (total === 0) return null;
    return Math.round((up / total) * 10000) / 100;
  }

  private async getLegacyOverview() {
    const today = dayjs().format('YYYY-MM-DD');
    const sevenDaysAgo = dayjs().subtract(6, 'day').format('YYYY-MM-DD');
    const todayStart = dayjs().startOf('day').toDate();
    const todayEnd = dayjs().endOf('day').toDate();

    const [
      todayPvUv,
      todayErrors,
      trend,
      uptime,
      uaDistribution,
      todayTopPages,
      latestErrors,
    ] = await Promise.all([
      // 今日实时 PV/UV
      this.pageViewRepository
        .createQueryBuilder('pv')
        .select('COUNT(*)', 'pv')
        .addSelect('COUNT(DISTINCT pv.sessionId)', 'uv')
        .where('pv.createTime >= :start AND pv.createTime <= :end', {
          start: todayStart,
          end: todayEnd,
        })
        .getRawOne<{ pv: string; uv: string }>(),

      // 今日实时错误数
      this.errorRepository
        .createQueryBuilder('err')
        .where('err.createTime >= :start AND err.createTime <= :end', {
          start: todayStart,
          end: todayEnd,
        })
        .getCount(),

      // 近 7 天趋势
      this.dailyStatRepository
        .createQueryBuilder('ds')
        .select(['ds.date', 'ds.pv', 'ds.uv', 'ds.errorCount'])
        .where('ds.date >= :start AND ds.date <= :end', {
          start: sevenDaysAgo,
          end: today,
        })
        .orderBy('ds.date', 'ASC')
        .getMany()
        .then((data) => this.handleTrendData(data)),

      // 近 24 小时可用率
      this.calculateUptime(24),

      // 今日浏览器和设备分布（从 page_views 中获取 UserAgent 字段，解析后统计）
      this.pageViewRepository
        .createQueryBuilder('pv')
        .select('pv.userAgent', 'userAgent')
        .where('pv.createTime >= :start AND pv.createTime <= :end', {
          start: todayStart,
          end: todayEnd,
        })
        .getRawMany<{ userAgent: string }>()
        .then((results) =>
          this.handleUserAgent(results.map((r) => r.userAgent)),
        ),

      // 今日热门页面 TOP5
      this.pageViewRepository
        .createQueryBuilder('pv')
        .select('pv.url', 'url')
        .addSelect('COUNT(*)', 'count')
        .where('pv.createTime >= :start AND pv.createTime <= :end', {
          start: todayStart,
          end: todayEnd,
        })
        .groupBy('pv.url')
        .orderBy('count', 'DESC')
        .limit(5)
        .getRawMany<{ url: string; count: string }>(),

      // 最新 5 条错误
      this.errorRepository
        .createQueryBuilder('err')
        .select([
          'err.id',
          'err.errorType',
          'err.message',
          'err.url',
          'err.createTime',
        ])
        .orderBy('err.createTime', 'DESC')
        .limit(5)
        .getMany(),
    ]);

    return {
      data: {
        today: {
          pv: Number(todayPvUv?.pv ?? 0),
          uv: Number(todayPvUv?.uv ?? 0),
          errorCount: todayErrors,
          topPages: todayTopPages.map((r) => ({
            url: r.url,
            count: Number(r.count),
          })),
          browserDistribution: uaDistribution.browserDistribution,
          deviceDistribution: uaDistribution.deviceDistribution,
        },
        trend,
        uptime,
        latestErrors,
      },
    };
  }

  private async getLegacyTraffic(query: DashboardQueryDto) {
    const { start, end } = this.getDateRange(query);
    const isHourly = query.granularity === 'hour' || start === end;

    const [trendRaw, hourlyTrendRaw, topPages, hourlyRaw, visitorsRaw] =
      await Promise.all([
        // PV/UV 日粒度趋势（仅多天时使用）
        isHourly
          ? Promise.resolve([] as Pick<DailyStat, 'date' | 'pv' | 'uv'>[])
          : this.dailyStatRepository
              .createQueryBuilder('ds')
              .select(['ds.date', 'ds.pv', 'ds.uv'])
              .where('ds.date >= :start AND ds.date <= :end', { start, end })
              .orderBy('ds.date', 'ASC')
              .getMany(),

        // PV/UV 小时粒度趋势（仅单天时使用）
        isHourly
          ? this.pageViewRepository
              .createQueryBuilder('pv')
              .select('HOUR(pv.createTime)', 'hour')
              .addSelect('COUNT(*)', 'pv')
              .addSelect('COUNT(DISTINCT pv.sessionId)', 'uv')
              .where(
                'DATE(pv.createTime) >= :start AND DATE(pv.createTime) <= :end',
                { start, end },
              )
              .groupBy('HOUR(pv.createTime)')
              .orderBy('hour', 'ASC')
              .getRawMany<{ hour: string; pv: string; uv: string }>()
          : Promise.resolve([] as { hour: string; pv: string; uv: string }[]),

        // 页面 Top5（来自 page_views 分组）
        this.pageViewRepository
          .createQueryBuilder('pv')
          .select('pv.url', 'url')
          .addSelect('COUNT(*)', 'count')
          .where(
            'DATE(pv.createTime) >= :start AND DATE(pv.createTime) <= :end',
            { start, end },
          )
          .groupBy('pv.url')
          .orderBy('count', 'DESC')
          .limit(5)
          .getRawMany<{ url: string; count: string }>(),

        // 访问时段分布（按小时分组，统计整个日期范围内各时段的 PV）
        this.pageViewRepository
          .createQueryBuilder('pv')
          .select('HOUR(pv.createTime)', 'hour')
          .addSelect('COUNT(*)', 'count')
          .where(
            'DATE(pv.createTime) >= :start AND DATE(pv.createTime) <= :end',
            { start, end },
          )
          .groupBy('HOUR(pv.createTime)')
          .orderBy('hour', 'ASC')
          .getRawMany<{ hour: string; count: string }>(),

        // 访客详情
        this.pageViewRepository
          .createQueryBuilder('pv')
          .innerJoin(
            (qb) => {
              return qb
                .select('p.sessionId', 'sessionId')
                .addSelect('MAX(p.createTime)', 'latestCreateTime')
                .from(PageView, 'p')
                .where(
                  'DATE(p.createTime) >= :start AND DATE(p.createTime) <= :end',
                  { start, end },
                )
                .groupBy('p.sessionId');
            },
            'latest',
            'pv.sessionId = latest.sessionId AND pv.createTime = latest.latestCreateTime',
          )
          .leftJoin(IpRegion, 'ir', 'pv.ip = ir.ip')
          .select('pv.ip', 'ip')
          .addSelect('pv.userAgent', 'userAgent')
          .addSelect('pv.createTime', 'createTime')
          .addSelect('ir.country', 'country')
          .addSelect('ir.province', 'province')
          .addSelect('ir.city', 'city')
          .addSelect('ir.isp', 'isp')
          .orderBy('pv.createTime', 'DESC')
          .getRawMany<{
            ip: string;
            userAgent: string;
            createTime: string;
            country: string;
            province: string;
            city: string;
            isp: string;
          }>(),
      ]);

    // 转换趋势数据格式，匹配前端 LineChart 所需结构
    let trend: {
      dateList: string[];
      pvData: { name: string; data: number[] };
      uvData: { name: string; data: number[] };
    };
    if (isHourly) {
      const hourlyMap = new Map(
        hourlyTrendRaw.map((r) => [
          Number(r.hour),
          { pv: Number(r.pv), uv: Number(r.uv) },
        ]),
      );
      trend = {
        dateList: Array.from({ length: 24 }, (_, i) => `${i}时`),
        pvData: {
          name: 'PV',
          data: Array.from({ length: 24 }, (_, i) => hourlyMap.get(i)?.pv ?? 0),
        },
        uvData: {
          name: 'UV',
          data: Array.from({ length: 24 }, (_, i) => hourlyMap.get(i)?.uv ?? 0),
        },
      };
    } else {
      trend = {
        dateList: trendRaw.map((item) => item.date),
        pvData: { name: 'PV', data: trendRaw.map((item) => item.pv) },
        uvData: { name: 'UV', data: trendRaw.map((item) => item.uv) },
      };
    }

    // 转换为 0-23 时完整数组，缺失时段补 0
    const hourlyMap = new Map(
      hourlyRaw.map((r) => [Number(r.hour), Number(r.count)]),
    );
    const hourlyDistribution = Array.from(
      { length: 24 },
      (_, i) => hourlyMap.get(i) ?? 0,
    );

    return {
      data: {
        trend,
        topPages: topPages.map((r) => ({ url: r.url, count: Number(r.count) })),
        hourlyDistribution,
        visitors: visitorsRaw.map((item) => ({
          ip: item.ip,
          userAgent: item.userAgent,
          createTime: item.createTime,
          country: item.country,
          province: item.province,
          city: item.city,
          isp: item.isp,
        })),
      },
    };
  }

  private async getLegacyErrors(query: DashboardQueryDto) {
    const { start, end } = this.getDateRange(query);
    const isHourly = query.granularity === 'hour' || start === end;

    const [trendRaw, hourlyTrendRaw, list]: [
      ErrorTrendItem[],
      HourlyErrorTrendRow[],
      ErrorListRow[],
    ] = await Promise.all([
      isHourly
        ? Promise.resolve([] as ErrorTrendItem[])
        : (this.dailyStatRepository
            .createQueryBuilder('ds')
            .select([
              'ds.jsErrorCount',
              'ds.promiseErrorCount',
              'ds.resourceErrorCount',
              'ds.ajaxErrorCount',
              'ds.networkErrorCount',
              'ds.otherErrorCount',
              'ds.date',
            ])
            .where('ds.date >= :start AND ds.date <= :end', { start, end })
            .orderBy('ds.date', 'ASC')
            .getMany() as Promise<ErrorTrendItem[]>),

      isHourly
        ? this.errorRepository
            .createQueryBuilder('err')
            .select('HOUR(err.createTime)', 'hour')
            .addSelect('COUNT(*)', 'count')
            .addSelect('err.errorType', 'errorType')
            .where(
              'DATE(err.createTime) >= :start AND DATE(err.createTime) <= :end',
              { start, end },
            )
            .groupBy('hour')
            .addGroupBy('err.errorType')
            .orderBy('hour', 'ASC')
            .getRawMany<HourlyErrorTrendRow>()
        : Promise.resolve([] as HourlyErrorTrendRow[]),

      // 错误列表
      this.errorRepository
        .createQueryBuilder('err')
        .select('err.id', 'id')
        .addSelect('err.message', 'message')
        .addSelect('err.errorType', 'errorType')
        .addSelect('err.createTime', 'lastSeen')
        .where(
          'DATE(err.createTime) >= :start AND DATE(err.createTime) <= :end',
          { start, end },
        )
        .orderBy('err.createTime', 'DESC')
        .getRawMany<ErrorListRow>(),
    ]);

    let trend: {
      dateList: string[];
      jsErrorCountData: { name: string; data: number[] };
      promiseErrorCountData: { name: string; data: number[] };
      resourceErrorCountData: { name: string; data: number[] };
      ajaxErrorCountData: { name: string; data: number[] };
      networkErrorCountData: { name: string; data: number[] };
      otherErrorCountData: { name: string; data: number[] };
    };
    if (isHourly) {
      const hourlyMap = new Map<
        number,
        {
          jsErrorCount: number;
          promiseErrorCount: number;
          resourceErrorCount: number;
          ajaxErrorCount: number;
          networkErrorCount: number;
          otherErrorCount: number;
        }
      >();

      const defaultHourly = {
        jsErrorCount: 0,
        promiseErrorCount: 0,
        resourceErrorCount: 0,
        ajaxErrorCount: 0,
        networkErrorCount: 0,
        otherErrorCount: 0,
      };

      for (const r of hourlyTrendRaw) {
        const hour = Number(r.hour);
        const current = hourlyMap.get(hour) ?? { ...defaultHourly };
        const count = Number(r.count);

        if (r.errorType === 'js' || r.errorType === 'framework') {
          current.jsErrorCount += count;
        } else if (r.errorType === 'promise') {
          current.promiseErrorCount = count;
        } else if (r.errorType === 'resource') {
          current.resourceErrorCount = count;
        } else if (r.errorType === 'ajax') {
          current.ajaxErrorCount = count;
        } else if (r.errorType === 'network') {
          current.networkErrorCount = count;
        } else {
          current.otherErrorCount += count;
        }
        hourlyMap.set(hour, current);
      }

      trend = {
        dateList: Array.from({ length: 24 }, (_, i) => `${i}时`),
        jsErrorCountData: {
          name: 'JS错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.jsErrorCount ?? 0,
          ),
        },
        promiseErrorCountData: {
          name: 'Promise错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.promiseErrorCount ?? 0,
          ),
        },
        resourceErrorCountData: {
          name: '资源错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.resourceErrorCount ?? 0,
          ),
        },
        ajaxErrorCountData: {
          name: '接口错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.ajaxErrorCount ?? 0,
          ),
        },
        networkErrorCountData: {
          name: '网络错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.networkErrorCount ?? 0,
          ),
        },
        otherErrorCountData: {
          name: '其他错误数',
          data: Array.from(
            { length: 24 },
            (_, i) => hourlyMap.get(i)?.otherErrorCount ?? 0,
          ),
        },
      };
    } else {
      trend = {
        dateList: trendRaw.map((item) => item.date),
        jsErrorCountData: {
          name: 'JS错误数',
          data: trendRaw.map((item) => item.jsErrorCount),
        },
        promiseErrorCountData: {
          name: 'Promise错误数',
          data: trendRaw.map((item) => item.promiseErrorCount),
        },
        resourceErrorCountData: {
          name: '资源错误数',
          data: trendRaw.map((item) => item.resourceErrorCount),
        },
        ajaxErrorCountData: {
          name: '接口错误数',
          data: trendRaw.map((item) => item.ajaxErrorCount),
        },
        networkErrorCountData: {
          name: '网络错误数',
          data: trendRaw.map((item) => item.networkErrorCount),
        },
        otherErrorCountData: {
          name: '其他错误数',
          data: trendRaw.map((item) => item.otherErrorCount),
        },
      };
    }

    return {
      data: {
        trend,
        list: list.map((r) => ({
          id: r.id,
          message: r.message,
          errorType: r.errorType,
          lastSeen: r.lastSeen,
        })),
      },
    };
  }

  async getErrorDetail(id: string) {
    const error = await this.errorRepository.findOneBy({ id });
    return { data: error };
  }

  private scopeFilter(
    alias: string,
    scope: Scope = 'front',
  ): string | undefined {
    if (scope === 'all') return undefined;
    return `${alias}.url ${scope === 'admin' ? 'REGEXP' : 'NOT REGEXP'} :adminUrl`;
  }

  private async visits(query: DashboardQueryDto): Promise<PageView[]> {
    const { start, end } = this.getDateRange(query);
    const qb = this.pageViewRepository
      .createQueryBuilder('pv')
      .where('DATE(pv.createTime) >= :start AND DATE(pv.createTime) <= :end', {
        start,
        end,
      })
      .orderBy('pv.createTime', 'ASC')
      .addOrderBy('pv.id', 'ASC');
    const scope = this.scopeFilter('pv', query.scope);
    if (scope) qb.andWhere(scope, { adminUrl: ADMIN_URL });
    if (query.sessionId)
      qb.andWhere('pv.sessionId = :sessionId', { sessionId: query.sessionId });
    return qb.getMany();
  }

  async getOverview(query: DashboardQueryDto = {}) {
    const visits = await this.visits(query);
    const [traffic, errors, uptime] = await Promise.all([
      this.getTraffic(query, visits),
      this.getErrors(query),
      this.calculateUptime(24),
    ]);
    const ua = this.handleUserAgent(visits.map((visit) => visit.userAgent));
    return {
      data: {
        today: {
          pv: visits.length,
          uv: new Set(visits.map((visit) => visit.sessionId)).size,
          errorCount: errors.data.list.reduce(
            (sum, error) => sum + error.count,
            0,
          ),
          topPages: traffic.data.topPages,
          browserDistribution: ua.browserDistribution,
          deviceDistribution: ua.deviceDistribution,
        },
        trend: {
          ...traffic.data.trend,
          errorCountData: errors.data.trend.errorCountData,
        },
        uptime,
        latestErrors: errors.data.list.slice(0, 5).map((error) => ({
          id: error.id,
          errorType: error.errorType,
          message: error.message,
          url: error.url,
          createTime: error.lastSeen,
        })),
      },
    };
  }

  async getTraffic(query: DashboardQueryDto = {}, existingVisits?: PageView[]) {
    const { start, end } = this.getDateRange(query);
    const visits = existingVisits ?? (await this.visits(query));
    const ips = [
      ...new Set(
        visits.map((visit) => visit.ip).filter((ip): ip is string => !!ip),
      ),
    ];
    const regions = ips.length
      ? await this.ipRegionRepository.find({ where: { ip: In(ips) } })
      : [];
    const regionMap = new Map(regions.map((region) => [region.ip, region]));
    const hourly = start === end;
    const keys = hourly
      ? Array.from({ length: 24 }, (_, index) => String(index))
      : getDateKeys(start, end);
    const traffic = new Map(
      keys.map((key) => [key, { pv: 0, sessions: new Set<string>() }]),
    );
    const hours = Array.from({ length: 24 }, () => 0);
    const visitors = new Map<
      string,
      {
        first: PageView;
        latest: PageView;
        count: number;
        referrer: string | null;
      }
    >();
    const pages = new Map<
      string,
      { url: string; title: string; count: number }
    >();
    for (const visit of visits) {
      const date = dayjs(visit.createTime);
      const key = hourly ? String(date.hour()) : date.format('YYYY-MM-DD');
      const point = traffic.get(key);
      if (point) {
        point.pv++;
        point.sessions.add(visit.sessionId);
      }
      hours[date.hour()]++;
      const pageUrl = normalizeUrl(visit.url);
      const page = pages.get(pageUrl) ?? { url: pageUrl, title: '', count: 0 };
      if (visit.title && !/^(文章详情|哲理源)(\s*\||$)/.test(visit.title))
        page.title = visit.title;
      page.count++;
      pages.set(pageUrl, page);
      const visitor = visitors.get(visit.sessionId);
      if (visitor) {
        visitor.latest = visit;
        visitor.count++;
        visitor.referrer ||= externalReferrer(visit.referrer, visit.url);
      } else {
        visitors.set(visit.sessionId, {
          first: visit,
          latest: visit,
          count: 1,
          referrer: externalReferrer(visit.referrer, visit.url),
        });
      }
    }
    return {
      data: {
        trend: {
          dateList: hourly ? keys.map((key) => `${key}时`) : keys,
          pvData: {
            name: '访问次数',
            data: keys.map((key) => traffic.get(key)!.pv),
          },
          uvData: {
            name: '访问会话数',
            data: keys.map((key) => traffic.get(key)!.sessions.size),
          },
        },
        topPages: [...pages.values()]
          .sort((a, b) => b.count - a.count)
          .slice(0, 10),
        hourlyDistribution: hours,
        visitors: [...visitors.entries()]
          .sort(
            (a, b) =>
              b[1].latest.createTime.getTime() -
              a[1].latest.createTime.getTime(),
          )
          .map(([sessionId, visitor]) => ({
            sessionId,
            ip: visitor.latest.ip,
            userAgent: visitor.latest.userAgent,
            createTime: visitor.latest.createTime,
            firstSeen: visitor.first.createTime,
            url: visitor.latest.url,
            title: visitor.latest.title,
            referrer: visitor.referrer,
            count: visitor.count,
            scope: isAdminUrl(visitor.latest.url) ? 'admin' : 'front',
            country: visitor.latest.ip
              ? (regionMap.get(visitor.latest.ip)?.country ?? null)
              : null,
            province: visitor.latest.ip
              ? (regionMap.get(visitor.latest.ip)?.province ?? null)
              : null,
            city: visitor.latest.ip
              ? (regionMap.get(visitor.latest.ip)?.city ?? null)
              : null,
            isp: visitor.latest.ip
              ? (regionMap.get(visitor.latest.ip)?.isp ?? null)
              : null,
          })),
      },
    };
  }

  async getVisitor(sessionId: string, query: DashboardQueryDto = {}) {
    const visits = await this.visits({ ...query, sessionId });
    return {
      data: visits.map((visit) => ({
        id: visit.id,
        url: visit.url,
        title: visit.title,
        referrer: visit.referrer,
        createTime: visit.createTime,
      })),
    };
  }

  async getErrors(query: DashboardQueryDto = {}) {
    const { start, end } = this.getDateRange(query);
    const qb = this.errorRepository
      .createQueryBuilder('err')
      .where(
        'DATE(err.createTime) >= :start AND DATE(err.createTime) <= :end',
        { start, end },
      )
      .orderBy('err.createTime', 'DESC')
      .addOrderBy('err.id', 'DESC');
    const scope = this.scopeFilter('err', query.scope);
    if (scope) qb.andWhere(scope, { adminUrl: ADMIN_URL });
    const rows = await qb.getMany();
    const hourly = start === end;
    const keys = hourly
      ? Array.from({ length: 24 }, (_, index) => String(index))
      : getDateKeys(start, end);
    const groups = new Map<
      string,
      { latest: MonitorError; count: number; pages: Set<string> }
    >();
    const trend = new Map(
      keys.map((key) => [
        key,
        {
          total: 0,
          js: 0,
          promise: 0,
          resource: 0,
          ajax: 0,
          network: 0,
          other: 0,
        },
      ]),
    );
    const ajax = new Set(
      rows
        .filter((row) => row.errorType === 'ajax')
        .map(
          (row) =>
            `${row.sessionId}:${dayjs(row.createTime).format('YYYY-MM-DD HH:mm:ss')}:${getErrorStatus(row)}`,
        ),
    );
    for (const row of rows) {
      if (isExpectedError(row)) continue;
      if (
        row.errorType === 'promise' &&
        getErrorStatus(row) &&
        ajax.has(
          `${row.sessionId}:${dayjs(row.createTime).format('YYYY-MM-DD HH:mm:ss')}:${getErrorStatus(row)}`,
        )
      )
        continue;
      const groupKey = errorGroupKey(row);
      const group = groups.get(groupKey);
      if (group) {
        group.count++;
        group.pages.add(row.url);
      } else
        groups.set(groupKey, {
          latest: row,
          count: 1,
          pages: new Set([row.url]),
        });
      const date = dayjs(row.createTime);
      const point = trend.get(
        hourly ? String(date.hour()) : date.format('YYYY-MM-DD'),
      );
      if (!point) continue;
      point.total++;
      if (row.errorType === 'js' || row.errorType === 'framework') point.js++;
      else if (row.errorType === 'promise') point.promise++;
      else if (row.errorType === 'resource') point.resource++;
      else if (row.errorType === 'ajax') point.ajax++;
      else if (row.errorType === 'network') point.network++;
      else point.other++;
    }
    const list = [...groups.values()].map(({ latest, count, pages }) => ({
      id: latest.id,
      errorType: latest.errorType,
      message: latest.message,
      lastSeen: latest.createTime,
      count,
      affectedPages: pages.size,
      url: latest.url,
      resourceUrl: latest.resourceUrl,
    }));
    const series = (
      field:
        | 'total'
        | 'js'
        | 'promise'
        | 'resource'
        | 'ajax'
        | 'network'
        | 'other',
      name: string,
    ) => ({
      name,
      data: keys.map((key) => trend.get(key)![field]),
    });
    return {
      data: {
        trend: {
          dateList: hourly ? keys.map((key) => `${key}时`) : keys,
          errorCountData: series('total', '错误总次数'),
          jsErrorCountData: series('js', '脚本错误'),
          promiseErrorCountData: series('promise', '异步错误'),
          resourceErrorCountData: series('resource', '资源加载失败'),
          ajaxErrorCountData: series('ajax', '接口错误'),
          networkErrorCountData: series('network', '网络错误'),
          otherErrorCountData: series('other', '其他错误'),
        },
        list,
      },
    };
  }

  async getUptime() {
    const twentyFourHoursAgo = dayjs().subtract(24, 'hour').toDate();
    const thirtyDaysAgo = dayjs().subtract(30, 'day').startOf('day').toDate();

    const [
      uptime24h,
      responseTrend,
      dailyStatusRaw,
      sslExpiry,
      failureRecords,
    ] = await Promise.all([
      // 可用率（近 24 小时）
      this.calculateUptime(24),

      // 响应时间趋势（近 24 小时，按小时分组）
      this.heartbeatRepository
        .createQueryBuilder('hb')
        .select("DATE_FORMAT(hb.checkTime, '%Y-%m-%d %H:00:00')", 'hour')
        .addSelect('AVG(hb.responseTime)', 'avgResponseTime')
        .addSelect('COUNT(*)', 'checkCount')
        .where('hb.checkTime >= :twentyFourHoursAgo', { twentyFourHoursAgo })
        .groupBy('hour')
        .orderBy('hour', 'ASC')
        .getRawMany<{
          hour: string;
          avgResponseTime: string;
          checkCount: string;
        }>(),

      // 30 天每日可用状态（按天聚合）
      this.heartbeatRepository
        .createQueryBuilder('hb')
        .select("DATE_FORMAT(hb.checkTime, '%Y-%m-%d')", 'date')
        .addSelect('COUNT(*)', 'total')
        .addSelect('SUM(CASE WHEN hb.isUp = 1 THEN 1 ELSE 0 END)', 'upCount')
        .where('hb.checkTime >= :thirtyDaysAgo', { thirtyDaysAgo })
        .groupBy('date')
        .orderBy('date', 'ASC')
        .getRawMany<{
          date: string;
          total: string;
          upCount: string;
        }>(),

      // 最新 SSL 到期时间
      this.heartbeatRepository
        .createQueryBuilder('hb')
        .select('hb.sslExpiry', 'sslExpiry')
        .where('hb.sslExpiry IS NOT NULL')
        .orderBy('hb.checkTime', 'DESC')
        .limit(1)
        .getRawOne<{ sslExpiry: string | null }>(),

      // 故障记录（isUp=false 的最近 20 条）
      this.heartbeatRepository
        .createQueryBuilder('hb')
        .select([
          'hb.id',
          'hb.targetUrl',
          'hb.statusCode',
          'hb.responseTime',
          'hb.errorMessage',
          'hb.checkTime',
        ])
        .where('hb.isUp = :isUp', { isUp: false })
        .orderBy('hb.checkTime', 'DESC')
        .limit(20)
        .getMany(),
    ]);

    // 构建 30 天每日状态（补齐无数据的日期）
    const dailyStatusMap = new Map<
      string,
      { total: number; upCount: number }
    >();
    for (const row of dailyStatusRaw) {
      dailyStatusMap.set(row.date, {
        total: Number(row.total),
        upCount: Number(row.upCount),
      });
    }

    const dailyStatus: {
      date: string;
      status: 'up' | 'down' | 'noData';
      description: string;
    }[] = [];
    for (let i = 29; i >= 0; i--) {
      const date = dayjs().subtract(i, 'day').format('YYYY-MM-DD');
      const dayData = dailyStatusMap.get(date);

      if (!dayData || dayData.total === 0) {
        dailyStatus.push({ date, status: 'noData', description: '无数据' });
      } else if (dayData.upCount === dayData.total) {
        dailyStatus.push({ date, status: 'up', description: '全天正常' });
      } else {
        const downCount = dayData.total - dayData.upCount;
        dailyStatus.push({
          date,
          status: 'down',
          description: `${downCount} 次故障`,
        });
      }
    }

    // 构建 24 小时响应趋势（补齐无数据的小时）
    const responseTrendMap = new Map<
      string,
      { hour: string; avgResponseTime: number | null; checkCount: number }
    >();
    for (const row of responseTrend) {
      responseTrendMap.set(row.hour, {
        hour: row.hour,
        avgResponseTime:
          row.avgResponseTime !== null
            ? Math.round(Number(row.avgResponseTime))
            : null,
        checkCount: Number(row.checkCount),
      });
    }

    const responseTrendChart: {
      hour: string;
      avgResponseTime: number | null;
      checkCount: number;
    }[] = [];
    for (let i = 23; i >= 0; i--) {
      const hourKey = dayjs()
        .subtract(i, 'hour')
        .startOf('hour')
        .format('YYYY-MM-DD HH:00:00');
      responseTrendChart.push(
        responseTrendMap.get(hourKey) ?? {
          hour: hourKey,
          avgResponseTime: null,
          checkCount: 0,
        },
      );
    }

    return {
      data: {
        uptime24h,
        responseTrend: responseTrendChart,
        dailyStatus,
        sslExpiry: sslExpiry?.sslExpiry ?? null,
        failureRecords,
      },
    };
  }

  async getUptimeRange(query: DashboardQueryDto) {
    const { start, end } = this.getDateRange(query);
    const rows = await this.heartbeatRepository
      .createQueryBuilder('hb')
      .where('DATE(hb.checkTime) >= :start AND DATE(hb.checkTime) <= :end', {
        start,
        end,
      })
      .orderBy('hb.checkTime', 'ASC')
      .getMany();
    const keys = getDateKeys(start, end);
    const single = start === end;
    const groups = new Map<string, Heartbeat[]>();
    for (const row of rows) {
      const key = single
        ? dayjs(row.checkTime).format('YYYY-MM-DD HH:00:00')
        : dayjs(row.checkTime).format('YYYY-MM-DD');
      const group = groups.get(key) ?? [];
      group.push(row);
      groups.set(key, group);
    }
    const trendKeys = single
      ? Array.from(
          { length: 24 },
          (_, i) => `${start} ${String(i).padStart(2, '0')}:00:00`,
        )
      : keys;
    const responseTrend = trendKeys.map((key) => {
      const group = groups.get(key) ?? [];
      return {
        hour: key,
        checkCount: group.length,
        avgResponseTime: group.length
          ? Math.round(
              group.reduce((sum, row) => sum + row.responseTime, 0) /
                group.length,
            )
          : null,
      };
    });
    const days = new Map<string, Heartbeat[]>();
    for (const row of rows) {
      const key = dayjs(row.checkTime).format('YYYY-MM-DD');
      const group = days.get(key) ?? [];
      group.push(row);
      days.set(key, group);
    }
    const dailyStatus = keys.map((date) => {
      const group = days.get(date) ?? [];
      const failed = group.filter((row) => !row.isUp).length;
      return {
        date,
        status: group.length ? (failed ? 'down' : 'up') : 'noData',
        description: !group.length
          ? '无数据'
          : failed
            ? `${failed} 次故障`
            : '全天正常',
      };
    });
    const ssl = await this.heartbeatRepository
      .createQueryBuilder('hb')
      .select('hb.sslExpiry', 'sslExpiry')
      .where('hb.sslExpiry IS NOT NULL')
      .orderBy('hb.checkTime', 'DESC')
      .limit(1)
      .getRawOne<{ sslExpiry: string | null }>();
    const up = rows.filter((row) => row.isUp).length;
    return {
      data: {
        uptime24h: rows.length
          ? Math.round((up / rows.length) * 10000) / 100
          : null,
        responseTrend,
        dailyStatus,
        sslExpiry: ssl?.sslExpiry ?? null,
        failureRecords: rows.filter((row) => !row.isUp).reverse(),
      },
    };
  }

  async getPerformance(query: DashboardQueryDto) {
    const { start, end } = this.getDateRange(query);
    const navigationType = query.navigationType || 'soft';
    const isSingleDay = start === end;

    const [cards, trend, slowPages] = await Promise.all([
      this.getPerformanceCards(start, end, navigationType),
      this.getPerformanceTrend(start, end, navigationType, isSingleDay),
      this.getSlowPages(start, end, navigationType),
    ]);

    return { data: { cards, trend, slowPages } };
  }

  private async getPerformanceCards(
    start: string,
    end: string,
    navigationType: string,
  ) {
    const qb = this.performanceRepository
      .createQueryBuilder('perf')
      .where(
        'DATE(perf.createTime) >= :start AND DATE(perf.createTime) <= :end',
        { start, end },
      );

    if (navigationType !== 'all') {
      qb.andWhere('perf.navigationType = :type', { type: navigationType });
    }

    if (navigationType === 'soft') {
      qb.select('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.cls)', 'avgCls')
        .addSelect('AVG(perf.inp)', 'avgInp')
        .addSelect('AVG(perf.navigationDuration)', 'avgNavDuration')
        .addSelect('COUNT(*)', 'sampleCount');
    } else if (navigationType === 'hard') {
      qb.select('AVG(perf.ttfb)', 'avgTtfb')
        .addSelect('AVG(perf.fcp)', 'avgFcp')
        .addSelect('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.cls)', 'avgCls')
        .addSelect('COUNT(*)', 'sampleCount');
    } else {
      qb.select('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.cls)', 'avgCls')
        .addSelect('AVG(perf.inp)', 'avgInp')
        .addSelect('COUNT(*)', 'sampleCount');
    }

    const raw = await qb.getRawOne<
      Record<string, string | null> & { sampleCount: string }
    >();

    const twoDecimal = (v: string | null | undefined) =>
      v !== null && v !== undefined ? Math.round(Number(v) * 100) / 100 : null;

    if (navigationType === 'soft') {
      return {
        avgLcp: twoDecimal(raw?.avgLcp),
        avgCls: twoDecimal(raw?.avgCls),
        avgInp: twoDecimal(raw?.avgInp),
        avgNavDuration: twoDecimal(raw?.avgNavDuration),
        sampleCount: Number(raw?.sampleCount ?? 0),
      };
    }
    if (navigationType === 'hard') {
      return {
        avgTtfb: twoDecimal(raw?.avgTtfb),
        avgFcp: twoDecimal(raw?.avgFcp),
        avgLcp: twoDecimal(raw?.avgLcp),
        avgCls: twoDecimal(raw?.avgCls),
        sampleCount: Number(raw?.sampleCount ?? 0),
      };
    }
    return {
      avgLcp: twoDecimal(raw?.avgLcp),
      avgCls: twoDecimal(raw?.avgCls),
      avgInp: twoDecimal(raw?.avgInp),
      sampleCount: Number(raw?.sampleCount ?? 0),
    };
  }

  private async getPerformanceTrend(
    start: string,
    end: string,
    navigationType: string,
    isSingleDay: boolean,
  ) {
    if (isSingleDay) {
      return this.getPerformanceTrendHourly(start, end, navigationType);
    }
    return this.getPerformanceTrendDaily(start, end, navigationType);
  }

  private async getPerformanceTrendHourly(
    start: string,
    end: string,
    navigationType: string,
  ) {
    const metricFields = this.getTrendMetrics(navigationType);
    const qb = this.performanceRepository
      .createQueryBuilder('perf')
      .select('HOUR(perf.createTime)', 'hour');

    for (const { expr, alias } of metricFields) {
      qb.addSelect(`AVG(${expr})`, alias);
    }

    qb.where(
      'DATE(perf.createTime) >= :start AND DATE(perf.createTime) <= :end',
      { start, end },
    );

    if (navigationType !== 'all') {
      qb.andWhere('perf.navigationType = :type', { type: navigationType });
    }

    qb.groupBy('HOUR(perf.createTime)').orderBy('hour', 'ASC');

    const rows = await qb.getRawMany<Record<string, string>>();

    const round2 = (v: string) => Math.round(Number(v) * 100) / 100;

    const series = metricFields.map(({ alias }) => {
      const map = new Map(rows.map((r) => [Number(r.hour), round2(r[alias])]));
      return {
        name: alias,
        data: Array.from({ length: 24 }, (_, i) => map.get(i) ?? 0),
      };
    });

    return {
      xData: Array.from({ length: 24 }, (_, i) => `${i}时`),
      series,
    };
  }

  private async getPerformanceTrendDaily(
    start: string,
    end: string,
    navigationType: string,
  ) {
    const metricFields = this.getTrendMetrics(navigationType);
    const qb = this.performanceRepository
      .createQueryBuilder('perf')
      .select('DATE(perf.createTime)', 'date');

    for (const { expr, alias } of metricFields) {
      qb.addSelect(`AVG(${expr})`, alias);
    }

    qb.where(
      'DATE(perf.createTime) >= :start AND DATE(perf.createTime) <= :end',
      { start, end },
    );

    if (navigationType !== 'all') {
      qb.andWhere('perf.navigationType = :type', { type: navigationType });
    }

    qb.groupBy('DATE(perf.createTime)').orderBy('date', 'ASC');

    const rows = await qb.getRawMany<Record<string, string>>();

    const round2 = (v: string) => Math.round(Number(v) * 100) / 100;

    const series = metricFields.map(({ alias }) => ({
      name: alias,
      data: rows.map((r) => round2(r[alias])),
    }));

    return {
      xData: rows.map((r) => dayjs(r.date).format('YYYY-MM-DD')),
      series,
    };
  }

  private getTrendMetrics(
    navigationType: string,
  ): { expr: string; alias: string }[] {
    switch (navigationType) {
      case 'soft':
        return [
          { expr: 'perf.lcp', alias: 'avgLcp' },
          { expr: 'perf.cls', alias: 'avgCls' },
          { expr: 'perf.inp', alias: 'avgInp' },
          { expr: 'perf.navigationDuration', alias: 'avgNavDuration' },
        ];
      case 'hard':
        return [
          { expr: 'perf.ttfb', alias: 'avgTtfb' },
          { expr: 'perf.fcp', alias: 'avgFcp' },
          { expr: 'perf.lcp', alias: 'avgLcp' },
          { expr: 'perf.cls', alias: 'avgCls' },
        ];
      default:
        return [
          { expr: 'perf.lcp', alias: 'avgLcp' },
          { expr: 'perf.cls', alias: 'avgCls' },
          { expr: 'perf.inp', alias: 'avgInp' },
        ];
    }
  }

  private async getSlowPages(
    start: string,
    end: string,
    navigationType: string,
  ) {
    const qb = this.performanceRepository
      .createQueryBuilder('perf')
      .where(
        'DATE(perf.createTime) >= :start AND DATE(perf.createTime) <= :end AND perf.lcp IS NOT NULL',
        { start, end },
      );

    if (navigationType !== 'all') {
      qb.andWhere('perf.navigationType = :type', { type: navigationType });
    }

    if (navigationType === 'soft') {
      qb.select('perf.fromUrl', 'fromUrl')
        .addSelect('perf.url', 'url')
        .addSelect('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.navigationDuration)', 'avgNavDuration')
        .addSelect('COUNT(*)', 'sampleCount')
        .groupBy('perf.fromUrl')
        .addGroupBy('perf.url');
    } else if (navigationType === 'hard') {
      qb.select('perf.url', 'url')
        .addSelect('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.fcp)', 'avgFcp')
        .addSelect('AVG(perf.ttfb)', 'avgTtfb')
        .addSelect('COUNT(*)', 'sampleCount')
        .groupBy('perf.url');
    } else {
      qb.select('perf.url', 'url')
        .addSelect('AVG(perf.lcp)', 'avgLcp')
        .addSelect('AVG(perf.inp)', 'avgInp')
        .addSelect('AVG(perf.fcp)', 'avgFcp')
        .addSelect('COUNT(*)', 'sampleCount')
        .groupBy('perf.url');
    }

    qb.orderBy('avgLcp', 'DESC').limit(10);

    const raw = await qb.getRawMany<Record<string, string>>();

    const twoDecimal = (v: string | null | undefined) =>
      v !== null && v !== undefined ? Math.round(Number(v) * 100) / 100 : null;

    return raw.map((r) => {
      const base = {
        url: r.url,
        avgLcp: twoDecimal(r.avgLcp),
        sampleCount: Number(r.sampleCount),
      };
      if (navigationType === 'soft') {
        return {
          ...base,
          fromUrl: r.fromUrl || '/',
          avgNavDuration: twoDecimal(r.avgNavDuration),
        };
      }
      if (navigationType === 'hard') {
        return {
          ...base,
          avgFcp: twoDecimal(r.avgFcp),
          avgTtfb: twoDecimal(r.avgTtfb),
        };
      }
      return {
        ...base,
        avgFcp: twoDecimal(r.avgFcp),
        avgInp: twoDecimal(r.avgInp),
      };
    });
  }
}

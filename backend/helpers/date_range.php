<?php
// Resolves global date filter presets + custom range into exact YYYY-MM-DD bounds
// and the matching previous equivalent period for growth comparison.

declare(strict_types=1);

function resolve_date_range(?string $range = null, ?string $from = null, ?string $to = null): array
{
    $range ??= input('range', '30d');
    $from ??= input('date_from');
    $to ??= input('date_to');
    if (!is_string($range) || ($from !== null && !is_string($from)) || ($to !== null && !is_string($to))) {
        error_response('Invalid date range.', 422);
    }

    $tz  = new DateTimeZone('Asia/Colombo');
    $now = new DateTimeImmutable('today', $tz);

    switch ($range) {
        case 'today':
            $start = $now;
            $end   = $now;
            $prevStart = $now->modify('-1 day');
            $prevEnd   = $now->modify('-1 day');
            $label = 'Today vs Yesterday';
            break;

        case 'yesterday':
            $start = $now->modify('-1 day');
            $end   = $now->modify('-1 day');
            $prevStart = $now->modify('-2 days');
            $prevEnd   = $now->modify('-2 days');
            $label = 'Yesterday vs Prior Day';
            break;

        case '7d':
            $end   = $now;
            $start = $now->modify('-6 days');
            $prevEnd   = $start->modify('-1 day');
            $prevStart = $prevEnd->modify('-6 days');
            $label = 'Last 7 Days vs Previous 7 Days';
            break;

        case 'this_month':
            $start = $now->modify('first day of this month');
            $end   = $now;
            $prevStart = $start->modify('-1 month');
            $prevEnd   = $start->modify('-1 day');
            $label = 'This Month vs Last Month';
            break;

        case 'last_month':
            $start = $now->modify('first day of last month');
            $end   = $now->modify('last day of last month');
            $prevStart = $start->modify('-1 month');
            $prevEnd   = $start->modify('-1 day');
            $label = 'Last Month vs Prior Month';
            break;

        case 'this_year':
            $start = new DateTimeImmutable($now->format('Y') . '-01-01', $tz);
            $end   = $now;
            $prevStart = $start->modify('-1 year');
            $prevEnd   = $end->modify('-1 year');
            $label = 'This Year vs Last Year';
            break;

        case 'custom':
            $dFrom = $from ? DateTimeImmutable::createFromFormat('!Y-m-d', $from, $tz) : false;
            $dTo   = $to ? DateTimeImmutable::createFromFormat('!Y-m-d', $to, $tz) : false;
            if ($dFrom && $dTo && $dFrom->format('Y-m-d') === $from && $dTo->format('Y-m-d') === $to && $dFrom <= $dTo) {
                $start = $dFrom;
                $end   = $dTo;
                $days  = max(1, (int) $start->diff($end)->days + 1);
                $prevEnd   = $start->modify('-1 day');
                $prevStart = $prevEnd->modify('-' . ($days - 1) . ' days');
                $label = $start->format('M j') . ' – ' . $end->format('M j, Y');
                break;
            }
            error_response('Choose a valid start and end date.', 422);
        case '90d':
            $end = $now;
            $start = $now->modify('-89 days');
            $prevEnd = $start->modify('-1 day');
            $prevStart = $prevEnd->modify('-89 days');
            $label = 'Last 90 Days vs Previous 90 Days';
            break;
        case '30d':
        default:
            $range = '30d';
            $end   = $now;
            $start = $now->modify('-29 days');
            $prevEnd   = $start->modify('-1 day');
            $prevStart = $prevEnd->modify('-29 days');
            $label = 'Last 30 Days vs Previous 30 Days';
            break;
    }

    return [
        'range'     => $range,
        'from'      => $start->format('Y-m-d'),
        'to'        => $end->format('Y-m-d'),
        'prev_from' => $prevStart->format('Y-m-d'),
        'prev_to'   => $prevEnd->format('Y-m-d'),
        'label'     => $label,
    ];
}

function pct_change(float|int $current, float|int $previous): ?float
{
    if ($previous == 0) {
        return $current == 0 ? 0.0 : null;
    }
    return round((($current - $previous) / abs($previous)) * 100, 1);
}

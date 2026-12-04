import { Module } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ProfitDetailsService } from './profit-details.service';
import { ReportsController } from './reports.controller';

@Module({ controllers: [ReportsController], providers: [ReportsService, ProfitDetailsService] })
export class ReportsModule { }

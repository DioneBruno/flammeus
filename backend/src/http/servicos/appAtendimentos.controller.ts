import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { AppAtendimentosUsecase } from "src/@modules/servicos/atendimentos/atendimentos.usecases";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { pessoaDoReq } from "./pessoaDoReq";

/** Conversas da pessoa com a equipe da empresa. Só a equipe inicia. */
@Controller("servicos/app/atendimentos")
export class AppAtendimentosController {
  constructor(
    readonly atendimentos: AppAtendimentosUsecase,
    readonly pessoas: PessoasRepository,
  ) {}

  @Get()
  async listar(@Req() req: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.atendimentos.listar(req.companyUuid, pessoa.uuid));
  }

  @Get(":uuid/mensagens")
  async mensagens(@Req() req: any, @Param("uuid") uuid: string, @Query("antesDe") antesDe: unknown, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.atendimentos.mensagens(req.companyUuid, pessoa.uuid, uuid, antesDe));
  }

  @Post(":uuid/mensagens")
  async enviar(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(201).json(await this.atendimentos.enviar(req.companyUuid, pessoa.uuid, uuid, body));
  }

  @Post(":uuid/lidas")
  async lidas(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.atendimentos.lidas(req.companyUuid, pessoa.uuid, uuid));
  }
}

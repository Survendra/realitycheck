import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as iam from 'aws-cdk-lib/aws-iam';

export class InfrastructureStack extends cdk.Stack {
  constructor(
    scope: Construct,
    id: string,
    props?: cdk.StackProps
  ) {
    super(scope, id, props);

    /*
     * ==========================
     * Cognito Authentication
     * ==========================
     */

    const userPool = new cognito.UserPool(
      this,
      'RealityCheckUserPool',
      {
        userPoolName: 'realitycheck-users',

        selfSignUpEnabled: true,

        signInAliases: {
          email: true,
        },

        passwordPolicy: {
          minLength: 8,
          requireLowercase: true,
          requireUppercase: true,
          requireDigits: true,
          requireSymbols: true,
        },

        removalPolicy:
          cdk.RemovalPolicy.RETAIN,
      }
    );

    const userPoolClient =
      userPool.addClient(
        'RealityCheckWebClient',
        {
          authFlows: {
            userPassword: true,
            userSrp: true,
          },
        }
      );

    /*
     * ==========================
     * DynamoDB
     * ==========================
     */

    const repositoriesTable =
      new dynamodb.Table(
        this,
        'RepositoriesTable',
        {
          partitionKey: {
            name: 'repository_id',
            type: dynamodb.AttributeType.STRING,
          },

          billingMode:
            dynamodb.BillingMode.PAY_PER_REQUEST,

          removalPolicy:
            cdk.RemovalPolicy.RETAIN,
        }
      );

    const analysesTable =
      new dynamodb.Table(
        this,
        'AnalysesTable',
        {
          partitionKey: {
            name: 'analysis_id',
            type: dynamodb.AttributeType.STRING,
          },

          billingMode:
            dynamodb.BillingMode.PAY_PER_REQUEST,

          removalPolicy:
            cdk.RemovalPolicy.RETAIN,
        }
      );

    const findingsTable =
      new dynamodb.Table(
        this,
        'FindingsTable',
        {
          partitionKey: {
            name: 'finding_id',
            type: dynamodb.AttributeType.STRING,
          },

          billingMode:
            dynamodb.BillingMode.PAY_PER_REQUEST,

          removalPolicy:
            cdk.RemovalPolicy.RETAIN,
        }
      );

    /*
     * ==========================
     * S3
     * ==========================
     */

    const reportsBucket =
      new s3.Bucket(
        this,
        'ReportsBucket',
        {
          blockPublicAccess:
            s3.BlockPublicAccess.BLOCK_ALL,

          encryption:
            s3.BucketEncryption.S3_MANAGED,

          versioned: true,

          removalPolicy:
            cdk.RemovalPolicy.RETAIN,

          autoDeleteObjects: false,
        }
      );

    /*
     * ==========================
     * SQS
     * ==========================
     */

    const analysisQueue =
      new sqs.Queue(
        this,
        'AnalysisQueue',
        {
          visibilityTimeout:
            cdk.Duration.minutes(15),

          retentionPeriod:
            cdk.Duration.days(4),
        }
      );

    /*
     * ==========================
     * API Lambda
     * ==========================
     *
     * Lambda source:
     * ../lambda/api/index.py
     */

    const apiLambda =
      new lambda.Function(
        this,
        'ApiLambda',
        {
          runtime:
            lambda.Runtime.PYTHON_3_13,

          handler:
            'index.handler',

          code:
            lambda.Code.fromAsset(
              path.join(
                __dirname,
                '../lambda/api'
              )
            ),

          environment: {
            REPOSITORIES_TABLE:
              repositoriesTable.tableName,

            ANALYSES_TABLE:
              analysesTable.tableName,

            FINDINGS_TABLE:
              findingsTable.tableName,

            ANALYSIS_QUEUE_URL:
              analysisQueue.queueUrl,

            REPORTS_BUCKET:
              reportsBucket.bucketName,
          },
        }
      );

    /*
     * ==========================
     * API Lambda Permissions
     * ==========================
     */

    repositoriesTable.grantReadWriteData(
      apiLambda
    );

    analysesTable.grantReadWriteData(
      apiLambda
    );

    findingsTable.grantReadWriteData(
      apiLambda
    );

    analysisQueue.grantSendMessages(
      apiLambda
    );

    apiLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['bedrock:InvokeModel', 'bedrock:ApplyGuardrail'],
        resources: ['*'],
      })
    );

    reportsBucket.grantReadWrite(
      apiLambda
    );

    /*
     * ==========================
     * Analysis Worker Lambda
     * ==========================
     *
     * Lambda source:
     * ../lambda/analysis-worker/index.py
     */

    const analysisWorkerLambda =
      new lambda.Function(
        this,
        'AnalysisWorkerLambda',
        {
          runtime:
            lambda.Runtime.PYTHON_3_13,

          handler:
            'index.handler',

          code:
            lambda.Code.fromAsset(
              path.join(
                __dirname,
                '../lambda/analysis-worker'
              )
            ),

          environment: {
            ANALYSES_TABLE:
              analysesTable.tableName,

            FINDINGS_TABLE:
              findingsTable.tableName,
          },

          timeout:
            cdk.Duration.minutes(5),
        }
      );

    /*
     * ==========================
     * Analysis Worker Permissions
     * ==========================
     */

    analysesTable.grantReadWriteData(
      analysisWorkerLambda
    );

    findingsTable.grantReadWriteData(
      analysisWorkerLambda
    );

    /*
     * ==========================
     * SQS → Analysis Worker
     * ==========================
     */

    analysisWorkerLambda.addEventSource(
      new lambdaEventSources.SqsEventSource(
        analysisQueue,
        {
          batchSize: 1,
        }
      )
    );

    /*
     * ==========================
     * API Gateway
     * ==========================
     */

    const api =
      new apigateway.RestApi(
        this,
        'RealityCheckApi',
        {
          restApiName:
            'realitycheck-api',

          description:
            'RealityCheck Software Health API',

          defaultCorsPreflightOptions: {
            allowOrigins: [
              'http://localhost:5173',
            ],
            allowMethods: [
              'GET',
              'POST',
              'OPTIONS',
            ],
            allowHeaders: [
              'Content-Type',
            ],
          },
        }
      );

    /*
     * ==========================
     * Health API
     * ==========================
     */

    const health =
      api.root.addResource(
        'health'
      );

    health.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * ==========================
     * Repository API
     * ==========================
     */

    const repositories =
      api.root.addResource(
        'repositories'
      );

    /*
     * GET /repositories
     */

    repositories.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * POST /repositories
     */

    repositories.addMethod(
      'POST',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * POST /webhooks/github
     */

    const webhooks =
      api.root.addResource('webhooks');
    const githubWebhook =
      webhooks.addResource('github');

    githubWebhook.addMethod(
      'POST',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    githubWebhook.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * POST /ai-insights
     */

    const aiInsights =
      api.root.addResource('ai-insights');

    aiInsights.addMethod(
      'POST',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * POST /chat
     */

    const chat =
      api.root.addResource('chat');

    chat.addMethod(
      'POST',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * ==========================
     * Analysis API
     * ==========================
     */

    const analyses =
      api.root.addResource(
        'analyses'
      );

    /*
     * GET /analyses
     */

    analyses.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * POST /analyses
     */

    analyses.addMethod(
      'POST',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * GET /analyses/{analysis_id}
     */

    const analysisById =
      analyses.addResource(
        '{analysis_id}'
      );

    analysisById.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * GET /analyses/{analysis_id}/findings
     */

    const analysisFindings =
      analysisById.addResource(
        'findings'
      );

    analysisFindings.addMethod(
      'GET',
      new apigateway.LambdaIntegration(
        apiLambda
      )
    );

    /*
     * ==========================
     * Step Functions
     * ==========================
     *
     * Placeholder workflow.
     *
     * The actual analysis currently
     * runs through:
     *
     * API
     *   ↓
     * SQS
     *   ↓
     * Analysis Worker
     */

    const analysisTask =
      new sfn.Pass(
        this,
        'AnalysisPlaceholder',
        {
          result:
            sfn.Result.fromObject({
              status:
                'ANALYSIS_WORKFLOW_READY',
            }),
        }
      );

    const stateMachine =
      new sfn.StateMachine(
        this,
        'AnalysisStateMachine',
        {
          definitionBody:
            sfn.DefinitionBody.fromChainable(
              analysisTask
            ),

          stateMachineName:
            'realitycheck-analysis',
        }
      );

    /*
     * ==========================
     * Outputs
     * ==========================
     */

    new cdk.CfnOutput(
      this,
      'ApiUrl',
      {
        value: api.url,
      }
    );

    new cdk.CfnOutput(
      this,
      'UserPoolId',
      {
        value:
          userPool.userPoolId,
      }
    );

    new cdk.CfnOutput(
      this,
      'UserPoolClientId',
      {
        value:
          userPoolClient.userPoolClientId,
      }
    );

    new cdk.CfnOutput(
      this,
      'RepositoriesTableName',
      {
        value:
          repositoriesTable.tableName,
      }
    );

    new cdk.CfnOutput(
      this,
      'AnalysesTableName',
      {
        value:
          analysesTable.tableName,
      }
    );

    new cdk.CfnOutput(
      this,
      'FindingsTableName',
      {
        value:
          findingsTable.tableName,
      }
    );

    new cdk.CfnOutput(
      this,
      'ReportsBucketName',
      {
        value:
          reportsBucket.bucketName,
      }
    );

    new cdk.CfnOutput(
      this,
      'AnalysisQueueUrl',
      {
        value:
          analysisQueue.queueUrl,
      }
    );

    new cdk.CfnOutput(
      this,
      'StateMachineArn',
      {
        value:
          stateMachine.stateMachineArn,
      }
    );
  }
}
